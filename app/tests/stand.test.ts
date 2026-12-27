// A tub, shower or backsplash standing in a room that is in the job: where it goes, what is left of the floor, and what is drawn there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ringArea } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { readCatalog } from '../src/core/catalog.ts';
import { findProducts, joinCatalog } from '../src/core/products.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { buildSpace, newShape, type Shape, type WallName } from '../src/core/spaces.ts';
import { placeIn, standIn, wallOf, type Standable } from '../src/core/stand.ts';
import { startedJob } from '../src/core/starter.ts';
import { toRoom, type Vec3 } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { shellOf } from '../src/view/shell.ts';
import { readFileSync } from 'node:fs';

const near = (a: readonly number[], b: readonly number[], e = 0.05) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < e, `${a} is not ${b}`));
const room = (w: number, d: number, turnDeg = 0, walls = {}): Job => { const job = startedJob('t', 'T', 'in'), shape = newShape('room', 'in') as Extract<Shape, { kind: 'room' }>;
  return { ...job, surfaces: buildSpace({ name: 'Bath', place: { x: 500, y: 300, z: 0, turnDeg }, shape: { ...shape, width: inches(w), depth: inches(d), walls: { ...shape.walls, ...walls } } }).surfaces }; };
const tub = (w = 60): Standable => ({ ...newShape('tub', 'in'), width: inches(w), depth: inches(32) } as Standable);
function put(job: Job, s: Standable, wall: WallName, across: number | null = null) {
  const stand = { floor: 'bath-floor', wall, across: across === null ? null : inches(across) }, { place, problem } = placeIn(job, stand, s); if (!place) return { problems: [problem!], notes: [], job, made: [] };
  const built = s.kind === 'shower' ? buildShower({ ...s, place }, job.surfaces.map(x => x.id)) : buildSpace({ name: 'S', place, shape: s }, job.surfaces.map(x => x.id)); assert.deepEqual(built.problems, []);
  const r = standIn(job, stand, s, place, built.surfaces, true); return { ...r, job: { ...job, surfaces: r.surfaces, things: r.things }, made: built.surfaces };
}
const floorOf = (job: Job) => job.surfaces.find(s => s.id === 'bath-floor')!, sqft = (job: Job) => ringArea(floorOf(job).outline) / inches(12) ** 2;

test('a tub at each wall stands with its back against it, also in a room that is turned, and the floor ends at it', () => {
  for (const turn of [0, 30]) for (const wall of ['back', 'left', 'right', 'front'] as const) {
    const job = room(60, 96, turn), w = wallOf(job.surfaces[0], wall)!, long = wall === 'back' || wall === 'front' ? 60 : 96; assert.ok(Math.abs(w.length - inches(long)) < 0.01);
    if (long === 96) { const r = put(job, tub(), wall, 12); near([sqft(r.job)], [40 - (60 + 2 * 4.5) * 32 / 144], 0.001); assert.match(r.notes.join(), /stands out into the room/); continue; }
    const r = put(job, tub(), wall); assert.deepEqual(r.problems, []);
    near([sqft(r.job)], [60 * 64 / 144], 0.001);
    // Its back wall starts at the left end of the wall and faces the room; the tub is drawn there in its size.
    const back = r.made[0], [low, end] = [toRoom(back, back.outline[0]), toRoom(back, back.outline[1])], at = (n: number): Vec3 => toRoom(job.surfaces[0], [w.left[0] + w.along[0] * n, w.left[1] + w.along[1] * n]);
    near(low.slice(0, 2), at(0)); near(end.slice(0, 2), at(inches(60)));
    const middle = toRoom(job.surfaces[0], [inches(30), inches(48)]), from = toRoom(back, [0, 0]), out = toRoom(back, [0, 0], 1); assert.ok((middle[0] - from[0]) * (out[0] - from[0]) + (middle[1] - from[1]) * (out[1] - from[1]) > 0, 'faces the room');
    assert.deepEqual(r.job.things.map(t => [t.kind, ...t.size]), [['tub', inches(60), inches(32), inches(20)]]); near([r.job.things[0].at.x, r.job.things[0].at.y], at(0));
    readJob(writeJob(r.job)); // still a valid job
  }
});

test('a shower in the corner takes its curb along, and what does not fit is refused in words', () => {
  const s: Standable = { kind: 'shower', ...newShower('in', 2), width: inches(48), depth: inches(36), bench: null, niches: [], curb: { height: inches(4), width: inches(5) }, drain: { type: 'linear', along: 'back', length: inches(48), width: inches(2.5) } };
  const r = put(room(96, 96), s, 'back'); assert.deepEqual(r.problems, []); near([sqft(r.job)], [64 - (48 + 4.5) * 41 / 144], 0.001); assert.equal(floorOf(r.job).outline.length, 6);
  assert.match(r.notes.join(), /Its right wall stands out into the room, 48 in from the corner/);
  assert.match(put(room(40, 96), s, 'back').problems[0], /40 in long, and this is 48 in wide/);
  assert.match(put(room(96, 96), s, 'back', 60).problems[0], /runs past the end/);
  assert.match(put(r.job, s, 'left', 40).problems[0], /left wall, which is 55 in long/, 'what the first one left of that wall');
  assert.match(put(r.job, { ...s, depth: inches(60) } as Standable, 'right').problems[0], /something stands there already/);
  const middle = put(room(96, 96), s, 'back', 24); assert.deepEqual(middle.problems, []); assert.match(middle.notes.join(), /left and right wall stands out/);
  assert.match(put(room(60, 32), tub(), 'back').problems.join(), /take up all/);
});

test('a side wall that stands out into the room takes its thickness off the floor, so the tile outside is not cut to the tile inside', () => {
  const s: Standable = { kind: 'shower', ...newShower('in', 2), width: inches(48), depth: inches(36), bench: null, niches: [], curb: { height: inches(4), width: inches(5) }, drain: { type: 'linear', along: 'back', length: inches(48), width: inches(2.5) } };
  const at = (stand: { across?: number; thick?: number }, space: Standable = s) => { const job = room(96, 96), whole = { floor: 'bath-floor', wall: 'back' as const, across: stand.across === undefined ? null : inches(stand.across), ...stand.thick === undefined ? {} : { thick: inches(stand.thick) } }, { place } = placeIn(job, whole, space); const r = standIn(job, whole, space, place!, [], false); assert.deepEqual(r.problems, []); return { r, job: { ...job, surfaces: r.surfaces } }; };
  // The floor is 96 in wide and starts at the left: 96 - 48 - 4 1/2 = 43 1/2 in are left beside the shower, and 55 in before it.
  const { r, job } = at({}), xs = floorOf(job).outline.map(p => p[0] / 25.4).sort((a, b) => a - b); near([xs[0], xs[2], xs[5]], [0, 52.5, 96]); assert.match(r.notes.join(), /ends at the outer face of that wall, counted as 4 1\/2 in thick \(2 x 4 studs/);
  near([sqft(at({ thick: 6.5 }).job)], [64 - 54.5 * 41 / 144], 0.001); near([sqft(at({ thick: 0 }).job)], [64 - 48 * 41 / 144], 0.001);
  // 46 in from the left corner and 2 in from the right one both walls stand free, and 2 in from a corner is all the wall there can be. A shower without that wall, and one that fills its wall, take nothing.
  near([sqft(at({ across: 46 }).job)], [64 - (4.5 + 48 + 2) * 41 / 144], 0.001); near([sqft(at({ across: 2 }).job)], [64 - (2 + 48 + 4.5) * 41 / 144], 0.001);
  near([sqft(at({}, { ...s, walls: { ...s.walls, right: false } } as Standable).job)], [64 - 48 * 41 / 144], 0.001); near([sqft(at({}, { ...s, width: inches(96) } as Standable).job)], [64 - 96 * 41 / 144], 0.001);
});

test('a backsplash brings cabinets, counter and range, and the floor stops under the toe kick but runs under the range', () => {
  const s = { ...newShape('backsplash', 'in'), width: inches(144), range: { across: inches(54), width: inches(36), top: inches(54), below: 0 } } as Standable, r = put(room(144, 168), s, 'back');
  assert.deepEqual(r.problems, []); near([sqft(r.job)], [168 - (144 - 36) * 21 / 144], 0.001);
  assert.deepEqual(r.job.things.map(t => t.kind), ['base-cabinets', 'box', 'base-cabinets', 'box', 'range']); const range = r.job.things.at(-1)!; near([range.size[0], range.at.x], [inches(36), 500 + inches(54)]);
  // The room is as large as its floor: no other floor round it, and the wall with the backsplash is one of its walls.
  const shell = shellOf(r.job)!; near([shell.box.p1 - shell.box.p0, shell.box.q1 - shell.box.q0], [inches(144), inches(168)], 1);
});

test('tile of the room behind a tub gives way, and what was settled along the floor stays with its sides', () => {
  const job = room(60, 96, 0, { back: true, left: true, right: true }), floor = floorOf(job), edge = { opening: null, side: 0, free: true };
  const was = { ...job, surfaces: job.surfaces.map(s => s === floor ? { ...s, edges: [{ ...edge, sealant: null, strips: [], against: false, laps: null } as unknown as typeof s.edges[number]] } : s) }, r = put(was, tub(), 'back');
  assert.deepEqual(r.problems, []); assert.equal(r.job.surfaces.some(s => s.id === 'bath-back-wall'), false, 'nothing of it is seen');
  for (const id of ['bath-left-wall', 'bath-right-wall']) near([ringArea(r.job.surfaces.find(s => s.id === id)!.outline)], [inches(48) * inches(64)], 5);
  const [e] = floorOf(r.job).edges, o = floorOf(r.job).outline; assert.equal(floorOf(r.job).edges.length, 1); near([o[e.side][1], o[(e.side + 1) % o.length][1]], [0, 0]);
});

test('a color word finds tile whose name does not say it', () => {
  const c = joinCatalog([readCatalog(JSON.parse(readFileSync(new URL('../src/catalog/daltile.json', import.meta.url), 'utf8')))]), pink = findProducts(c, { text: 'pink', shelf: 'tile' });
  assert.ok(pink.some(f => f.items.some(i => i.name.startsWith('Charming Peach')))); assert.ok(pink.every(f => f.items.every(i => i.color)));
  assert.match(findProducts(c, { text: 'blue 3 x 6', shelf: 'tile' })[0].items[0].name + findProducts(c, { text: 'blue 3 x 6', shelf: 'tile' })[0].product.name, /blue/i, 'names that say it come first');
});

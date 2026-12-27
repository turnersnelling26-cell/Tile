// “The wall is 11 ft 4, not 10 ft”: a backsplash takes another size, with the kitchen round it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, driftedFrom } from '../src/core/compose.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { drawnSpace } from '../src/core/saidSpace.ts';
import { fitIn } from '../src/core/fitted.ts';
import { buildSpace, newShape, type Backsplash, type Room } from '../src/core/spaces.ts';
import { placeIn, standIn } from '../src/core/stand.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { withThings } from '../src/core/things.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { resizeSpace, spaceAt, spacesIn } from '../src/install/resize.ts';

const near = (a: number, b: number, what = '') => assert.ok(Math.abs(a - b) < 0.1, `${what}: ${a / 25.4} is not ${b / 25.4} in`), IN = inches(1);
const splash = (s: Partial<Backsplash>): Job => { const b = buildSpace({ name: 'Backsplash', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('backsplash', 'in') as Backsplash, ...s } }); assert.deepEqual(b.problems, []); const job = startedJob('t', 'T', 'in'); return readJob(writeJob({ ...job, surfaces: b.surfaces, layers: b.surfaces.map(x => newField(`f-${x.id}`, 'Tile', x.id)) })); };
const kitchen = (): Job => { const d = drawnSpace('backsplash', '10 feet of counter, 18 inches high, white oak cabinets and a 36 inch range with a hood', '', 'in', 2), job = startedJob('k', 'K', 'in'); return readJob(writeJob({ ...job, surfaces: d.surfaces, things: withThings([], d.things), layers: d.surfaces.map(s => newField(`f-${s.id}`, 'Tile', s.id)) })); };
const hole = { type: 'outlet' as const, wall: 'back' as const, up: 4 * IN, width: 2.25 * IN, height: 3.75 * IN, depth: 0 }, at = (job: Job, i: number, k = 0) => bounds([job.surfaces[k].openings[i].outline]);

test('a longer wall: range, hood and the tile behind them stay in the middle, cabinets and counter reach the ends', () => {
  const job = kitchen(), was = spacesIn(job); assert.equal(was.length, 1); near(was[0].width, 120 * IN); near(was[0].height, 18 * IN); assert.deepEqual(was[0].can, ['width', 'height']);
  const { job: next, notes } = resizeSpace(job, job.surfaces[0].id, { width: 136 * IN }), of = (k: string) => next.things.filter(t => t.kind === k); assert.match(notes.join('\n'), /in the middle of the wall again/);
  for (const k of ['range', 'hood']) near(of(k)[0].at.x + of(k)[0].size[0] / 2, 68 * IN, k);
  for (const k of ['base-cabinets', 'wall-cabinets', 'box']) { const [a, b] = of(k).sort((p, q) => p.at.x - q.at.x); near(a.at.x, 0, k); near(a.at.x + a.size[0], 50 * IN, k); near(b.at.x, 86 * IN, k); near(b.at.x + b.size[0], 136 * IN, k); }
  const high = next.surfaces[0].outline.filter(p => p[1] > 29 * IN).map(p => p[0]).sort((a, b) => a - b); near(high[0], 50 * IN); near(high[1], 86 * IN);
  const back = resizeSpace(next, job.surfaces[0].id, { width: 120 * IN }).job; back.things.forEach((t, i) => { near(t.at.x, job.things[i].at.x, t.name); near(t.size[0], job.things[i].size[0], t.name); }); assert.deepEqual(back.surfaces[0].outline, job.surfaces[0].outline);
});

test('outlets and a window keep their distance from the end they are nearer to, whichever end moves', () => {
  const job = splash({ holes: [{ ...hole, across: 10 * IN }, { ...hole, across: 100 * IN }, { ...hole, type: 'window', across: 40 * IN, up: 6 * IN, width: 40 * IN, height: 10 * IN }], width: 120 * IN }), id = job.surfaces[0].id;
  for (const side of ['left', 'right'] as const) {
    const n = resizeSpace(job, id, { width: 136 * IN, moves: { width: side } }).job; near(at(n, 0).x0, 10 * IN); near(at(n, 1).x0, 116 * IN); near((at(n, 2).x0 + at(n, 2).x1) / 2, 68 * IN, 'the window was in the middle'); near(toRoom(n.surfaces[0], [0, 0])[0], side === 'left' ? -16 * IN : 0);
  }
  assert.throws(() => resizeSpace(job, id, { width: 42 * IN }), /Outlet|Window/); assert.throws(() => resizeSpace(job, id, { depth: 20 * IN }), /no depth/); assert.throws(() => resizeSpace(job, id, { height: 6 * IN }), /stick out/);
});

test('higher and lower: cabinets go along a little, a higher part is swallowed, and what is hidden or bare is said', () => {
  const job = kitchen(), id = job.surfaces[0].id, up = resizeSpace(job, id, { height: 20 * IN }), hung = (j: Job) => j.things.filter(t => t.kind === 'wall-cabinets').map(t => t.at.z / IN); assert.ok(hung(up.job).every(z => Math.abs(z - 56) < 0.01)); assert.equal(up.job.surfaces[0].outline.length, job.surfaces[0].outline.length);
  const all = resizeSpace(job, id, { height: 60 * IN }); assert.equal(all.job.surfaces[0].outline.length, 4); assert.ok(hung(all.job).every(z => Math.abs(z - 54) < 0.01)); assert.match(all.notes.join('\n'), /hang in front of the tile/); assert.match(all.notes.join('\n'), /just as high now/);
  assert.match(resizeSpace(job, id, { height: 4 * IN }).notes.join('\n'), /14 in of bare wall/); near((spaceAt(all.job, 'backsplash') as { height: number }).height, 60 * IN);
});

test('round a corner every wall has its own width and one height, and they stay together', () => {
  const job = splash({ width: 120 * IN, left: 36 * IN, right: 24 * IN }), [back, left, right] = job.surfaces, one = spacesIn(job); assert.equal(one.length, 1); assert.equal(one[0].splash!.others.length, 2);
  const wide = resizeSpace(job, back.id, { width: 130 * IN }); assert.equal(wide.notes.filter(n => /no longer touch/.test(n)).length, 0); near(wide.job.surfaces.find(s => s.id === right.id)!.place.x, 130 * IN); near(wide.job.surfaces.find(s => s.id === left.id)!.place.x, 0);
  // The free end of a side wall moves, not its corner.
  const long = resizeSpace(job, left.id, { width: 50 * IN }).job.surfaces.find(s => s.id === left.id)!; near(long.place.y, -50 * IN); const r = resizeSpace(job, right.id, { width: 50 * IN }).job.surfaces.find(s => s.id === right.id)!; near(r.place.y, 0); near(toRoom(r, [50 * IN, 0])[1], -50 * IN);
  const high = resizeSpace(job, left.id, { height: 24 * IN }).job.surfaces; for (const s of high) near(bounds([s.outline]).y1, 24 * IN, s.name);
});

test('tile that was even at both ends is even again, and a composed wall is painted again', () => {
  const job = splash({ width: 120 * IN }), id = job.surfaces[0].id, tile = job.layers[0] as FieldLayer, lay = { ...job, layers: [{ ...tile, origin: [60.0625 * IN, 0] as [number, number] }] }, n = resizeSpace(lay, id, { width: 124 * IN }).job; const half = 6.125 * IN / 2, off = ((n.layers[0] as FieldLayer).origin[0] - 62.0625 * IN) / half; assert.ok(Math.abs(off - Math.round(off)) < 0.02, `a joint or the middle of a tile in the middle: ${off}`);
  const tiles = { a: tile.material, b: 'white-gloss-3x6' }, other = { ...job.materials.find(m => m.id === tile.material)!, id: 'dark', name: 'Dark', color: '#222222' } as Job['materials'][number];
  const made = compose({ ...lay, materials: [...lay.materials, other] }, { surfaces: [id], tiles: { ...tiles, b: 'dark' }, shapes: { edge: { line: [[0, 4], [60, 12], [120, 6]] } }, paint: [{ tiles: ['b'], where: 'above(edge) > 0' }, { tiles: ['a'], where: 'above(edge) <= 0' }], unit: IN }).job, big = resizeSpace(made, id, { width: 136 * IN });
  assert.match(big.notes.join('\n'), /painted again/); assert.match(big.notes.join('\n'), /stretched with it/); assert.deepEqual(driftedFrom(big.job)!.surfaces, []); near((big.job.composed![0].shapes!.edge.line!.at(-1)![0]) * IN, 136 * IN);
});

test('a niche goes along with its inside, and the joints of its back stay behind those of the wall', () => {
  const job = splash({ width: 120 * IN, height: 30 * IN }), id = job.surfaces[0].id, start = { ...job, layers: job.layers.map(l => ({ ...l, origin: [0, 0] as [number, number] })) as Job['layers'] }, set = fitIn(start, id, 'niche', [90 * IN, 8 * IN], { width: 12 * IN, height: 12 * IN }).job, next = resizeSpace(set, id, { width: 136 * IN }).job;
  const back = (j: Job) => j.surfaces.find(s => s.id.endsWith('niche-back'))!, joint = (j: Job) => { const w = toRoom(j.surfaces[0], (j.layers.find(l => l.surface === id) as FieldLayer).origin)[0], b = toRoom(back(j), (j.layers.find(l => l.surface === back(j).id) as FieldLayer).origin)[0]; return w - b; };
  near(toRoom(back(next), back(next).outline[0])[0] - toRoom(back(set), back(set).outline[0])[0], 16 * IN); near(joint(next), joint(set)); assert.ok(next.surfaces.every((s, i) => s.id === set.surfaces[i].id));
});

test('in a room the floor goes on ending at the cabinets, or it is said that the wall reaches the corner', () => {
  const room = buildSpace({ name: 'Room', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: 168 * IN, depth: 144 * IN } }), start = { ...startedJob('r', 'R', 'in'), surfaces: room.surfaces, layers: [] };
  const kitchenAt = (width: number, across: number, wall: 'left' | 'back'): Job => { const shape = { ...newShape('backsplash', 'in') as Backsplash, width: width * IN, range: { across: (width - 30) / 2 * IN, width: 30 * IN, top: 30 * IN, below: 0 } }, stand = { floor: 'room-floor', wall, across: across * IN }, spot = placeIn(start, stand, shape); assert.ok(spot.place); const made = standIn(start, stand, shape, spot.place!, buildSpace({ name: 'Backsplash', place: spot.place!, shape }, ['room-floor']).surfaces, true); assert.deepEqual(made.problems, []); return { ...start, surfaces: made.surfaces, things: made.things }; };
  const corners = (j: Job) => { const f = j.surfaces.find(s => s.id === 'room-floor')!; return f.outline.map(p => toRoom(f, p).map(v => Math.round(v / IN * 10) / 10).join()).sort(); };
  for (const wall of ['left', 'back'] as const) { const { job: got, notes } = resizeSpace(kitchenAt(96, 12, wall), 'Backsplash', { width: 114 * IN }); assert.deepEqual(corners(got), corners(kitchenAt(114, 12, wall)), wall); assert.doesNotMatch(notes.join(), /left as it is/); }
  assert.match(resizeSpace(kitchenAt(168, 0, 'back'), 'Backsplash', { width: 150 * IN }).notes.join(), /reaches its corner/);
});

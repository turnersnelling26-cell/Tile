// The builders of backsplashes, rooms, fireplaces, tubs, steps and panels: sizes worked out by hand, and faces that meet as they should.
import test from 'node:test';
import assert from 'node:assert/strict';
import { area } from '../src/core/geometry.ts';
import { checkJob, type Job, type Surface } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { decideCorners, meetings, outsides } from '../src/core/sides.ts';
import { buildSpace, freePlace, newShape, SPACES, wallsRound, type Backsplash, type Block, type BuiltSpace, type Fireplace, type Hole, type Room, type Shape, type Steps, type Tub } from '../src/core/spaces.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { tileable, toRoom } from '../src/core/surface.ts';
import { buildScene, openTowards } from '../src/view/scene.ts';
import { check } from './corners.ts';

const near = (a: number, b: number, what = '', off = 0.01) => assert.ok(Math.abs(a - b) <= off, `${what} ${a} is not ${b}`);
const at = { x: 0, y: 0, z: 0, turnDeg: 0 };
const build = (shape: Shape, place = at) => buildSpace({ name: 'S', place, shape });
const make = <T extends Shape>(kind: T['kind'], patch: Partial<T>): T => ({ ...newShape(kind, 'mm') as T, ...patch });
const get = (b: BuiltSpace, name: string): Surface => { const s = b.surfaces.find(x => x.name === `S ${name}`); assert.ok(s, `no ${name} in ${b.surfaces.map(x => x.name)}`); return s; };
const net = (b: BuiltSpace, name: string) => area(tileable(get(b, name)));
const jobOf = (surfaces: Surface[]): Job => ({ ...newJob('t', 'T', 'mm'), surfaces });
/** How the faces join, as "front > hearth: inside". A pair that touches along more than one side is listed once. */
const joins = (b: BuiltSpace) => [...new Set(meetings(jobOf(b.surfaces)).map(m => `${m.one.surface.name.slice(2)} > ${m.other.surface.name.slice(2)}: ${m.corner}`))].sort();
const says = (shape: Shape, words: RegExp) => assert.match(build(shape).problems.join(' ') || 'none', words);
/** Tiles every face, decides the corners, and checks that no two tiles are in one place at the outside ones. */
function tiled(b: BuiltSpace, corners: number) {
  assert.deepEqual(b.problems, []);
  const job = jobOf(b.surfaces);
  job.layers = job.surfaces.map(s => newField(`${s.id}-tile`, 'Tile', s.id));
  job.surfaces = decideCorners(job);
  for (const s of job.surfaces) assert.ok(layoutSurface(job, s.id).layers[0].pieces.length, s.name);
  assert.equal(check(job, 'S'), corners);
  return job;
}
const hole = (patch: Partial<Hole>): Hole => ({ wall: 'back', type: 'window', across: 0, up: 0, width: 100, height: 100, depth: 0, ...patch });

test('every kind can be built as it starts, and fits in a job file', () => {
  for (const units of ['in', 'mm'] as const) for (const [kind] of SPACES) {
    const b = buildSpace({ name: 'S', place: { x: 100, y: -50, z: 20, turnDeg: 30 }, shape: newShape(kind, units) });
    assert.deepEqual(b.problems, [], kind);
    assert.ok(b.surfaces.length);
    assert.deepEqual(checkJob(jobOf(b.surfaces)).surfaces, b.surfaces);
  }
});

test('a backsplash goes round a range, a window and an outlet, and on round the corners', () => {
  const shape = make<Backsplash>('backsplash', { width: 3000, height: 450, counter: 900, left: 600, right: 500, top: 635, range: { across: 1000, width: 760, top: 800, below: 300 },
    holes: [hole({ across: 2000, up: 250, width: 700, height: 900 }), hole({ type: 'outlet', across: 300, up: 150, width: 70, height: 115 }), hole({ type: 'outlet', wall: 'left', across: 200, up: 150, width: 70, height: 115 })] });
  const b = build(shape), back = get(b, 'back wall');
  assert.deepEqual(b.problems, []);
  // 3000 x 450, and behind the range 350 more above and 300 below. The window takes 200 of its height, up to where the tile stops.
  near(net(b, 'back wall'), 3000 * 450 + 760 * (350 + 300) - 700 * 200 - 70 * 115, '', 1);
  assert.deepEqual(back.outline, [[0, 0], [1000, 0], [1000, -300], [1760, -300], [1760, 0], [3000, 0], [3000, 450], [1760, 450], [1760, 800], [1000, 800], [1000, 450], [0, 450]]);
  assert.deepEqual(back.openings.map(o => [o.id, o.name, o.type]), [['window', 'Window', 'window'], ['outlet-1', 'Outlet 1', 'outlet']]);
  assert.deepEqual(toRoom(back, [0, 0]), [0, 0, 900]);
  near(net(b, 'left wall'), 600 * 450 - 70 * 115, '', 1);
  // The range stands on the floor, so the counter is in two parts.
  near(net(b, 'counter 1'), 1000 * 635, '', 1); near(net(b, 'counter 2'), 1240 * 635, '', 1);
  assert.deepEqual(joins(b), ['back wall > counter 1: inside', 'back wall > counter 2: inside', 'back wall > left wall: inside', 'back wall > right wall: inside', 'left wall > counter 1: inside', 'right wall > counter 2: inside']);

  // A window that is tiled inside: 4 more faces, each 100 deep. One that stands on the counter has no sill of its own.
  const deep = (up: number) => build(make<Backsplash>('backsplash', { width: 2400, height: 450, holes: [hole({ across: 1000, up, width: 600, height: 300, depth: 100 })] }));
  assert.deepEqual(deep(100).surfaces.map(s => s.name), ['S back wall', 'S window, sill', 'S window, top', 'S window, left', 'S window, right']);
  assert.equal(deep(0).surfaces.length, 4);
  near(net(deep(100), 'window, sill'), 600 * 100, '', 1); near(net(deep(100), 'window, left'), 300 * 100, '', 1);
  tiled(deep(100), 4);
  assert.match(deep(300).notes.join(), /goes on above the tile/);
  assert.equal(deep(300).surfaces.length, 1);

  says(make<Backsplash>('backsplash', { holes: [hole({ across: 2350 })] }), /Window runs past the end of the back wall/);
  says(make<Backsplash>('backsplash', { holes: [hole({ wall: 'left' })] }), /no tile on the left wall/);
  says(make<Backsplash>('backsplash', { holes: [hole({ up: 500 })] }), /not on the tiled part/);
  says(make<Backsplash>('backsplash', { range: { across: 2000, width: 760, top: 800, below: 0 } }), /runs past the end/);
});

test('a room has a wall on each side chosen, also round a corner that is left out', () => {
  const all = { back: true, left: true, right: true, front: true };
  for (const corner of ['back-left', 'back-right', 'front-left', 'front-right'] as const) {
    const b = build(make<Room>('room', { width: 3000, depth: 2000, height: 1200, walls: all, notch: { corner, width: 800, depth: 500 } }));
    near(net(b, 'floor'), 3000 * 2000 - 800 * 500, corner, 1);
    // The walls together are as long as the way round the floor, which a corner left out does not change.
    near(b.surfaces.slice(1).reduce((t, s) => t + area(tileable(s)), 0), 2 * (3000 + 2000) * 1200, corner, 1);
    const found = joins(b);
    assert.equal(b.surfaces.length, 7);
    assert.equal(found.filter(x => x.startsWith('floor')).length, 6, corner);
    assert.equal(found.filter(x => x.endsWith('outside')).length, 1, corner);
    assert.equal(found.filter(x => x.endsWith('inside')).length, 6 + 5, corner);
    if (corner === 'back-left') tiled(b, 1);
  }
  // Without one of the walls beside it, the corner left out has none either.
  assert.equal(build(make<Room>('room', { walls: { ...all, left: false }, notch: { corner: 'back-left', width: 800, depth: 500 } })).surfaces.length, 4);

  const b = build(make<Room>('room', { width: 3000, depth: 2000, height: 1200, walls: all, holes: [hole({ type: 'door', wall: 'front', across: 500, up: 300, width: 900, height: 2000 }), hole({ wall: 'right', across: 100, up: 900, width: 600, height: 600 })] }));
  assert.deepEqual(b.problems, []);
  // The door goes from the floor to above the tile. Seen from inside, the left end of the front wall is at the right of the plan.
  near(net(b, 'front wall'), 2100 * 1200, '', 1);
  assert.deepEqual(toRoom(get(b, 'front wall'), [500, 0]).map(v => +v.toFixed(3)), [2500, -2000, 0]);
  near(net(b, 'right wall'), 2000 * 1200 - 600 * 300, '', 1);
  assert.deepEqual(toRoom(get(b, 'right wall'), [100, 0]).map(v => +v.toFixed(3)), [3000, -100, 0]);
  assert.ok(build(make<Room>('room', { outdoors: true })).surfaces[0].outdoors);
  says(make<Room>('room', { width: 3000, notch: { corner: 'back-left', width: 3000, depth: 500 } }), /takes up the whole width/);
});

test('a fireplace has its sides, the inside of the opening, a raised hearth and a mantel', () => {
  const shape = make<Fireplace>('fireplace', { width: 1500, height: 1400, projection: 400, opening: { across: 300, up: 0, width: 900, height: 700, depth: 120 }, hearth: { width: 1300, depth: 450, height: 200 }, mantel: { up: 1100, width: 1500, height: 80 } });
  const b = build(shape);
  // The front goes down to the floor beside the hearth: 100 wide on both sides.
  near(net(b, 'front'), 1500 * 1400 - 1300 * 200 - 900 * 700 - 1500 * 80, '', 1);
  near(net(b, 'left side'), 400 * 1400, '', 1); near(net(b, 'hearth'), 1300 * 450, '', 1); near(net(b, 'hearth, right end'), 450 * 200, '', 1);
  near(net(b, 'firebox, left'), 120 * 700, '', 1);
  assert.equal(b.surfaces.length, 10);
  assert.deepEqual(joins(b), ['firebox, top > firebox, left: inside', 'firebox, top > firebox, right: inside', 'front > firebox, left: outside', 'front > firebox, right: outside', 'front > firebox, top: outside',
    'front > hearth, left end: inside', 'front > hearth, right end: inside', 'front > hearth: inside', 'front > left side: outside', 'front > right side: outside',
    'hearth > hearth, front: outside', 'hearth > hearth, left end: outside', 'hearth > hearth, right end: outside', 'hearth, front > hearth, left end: outside', 'hearth, front > hearth, right end: outside'].sort());
  assert.match(b.notes.join(), /does not check heat/);
  const job = tiled(b, 10), { scene } = buildScene(job);
  // The dark inside of the firebox stands at the back of the tiled opening, 120 behind the face.
  const box = scene.getObjectByName('s-front/opening-firebox') as any;
  box.geometry.computeBoundingBox();
  near(box.geometry.boundingBox.max.z, -0.12, '', 1e-6);

  const flat = build(make<Fireplace>('fireplace', {}));
  assert.deepEqual(flat.surfaces.map(s => [s.name, s.type]), [['S front', 'wall'], ['S hearth', 'floor']]);
  says({ ...shape, opening: { ...shape.opening, height: 1300 } }, /higher than the tile/);
  says({ ...shape, mantel: { up: 800, width: 1500, height: 80 } }, /covers part of the firebox/);
  says({ ...shape, opening: { ...shape.opening, across: 700 } }, /past the side/);
});

test('the walls round a tub stand on its rim and go down to the floor beside it', () => {
  const b = build(make<Tub>('tub', { width: 1500, depth: 750, rim: 500, height: 2100, past: 100, apron: true, niches: [{ wall: 'right', across: 200, up: 1200, width: 300, height: 400, depth: 90 }] }));
  near(net(b, 'back wall'), 1500 * 1600, '', 1);
  near(net(b, 'left wall'), 750 * 1600 + 100 * 2100, '', 1);
  near(net(b, 'right wall'), 750 * 1600 + 100 * 2100 - 300 * 400, '', 1);
  near(net(b, 'front of the tub'), 1500 * 500, '', 1);
  // The right wall is seen the other way round, so its foot is at the right.
  assert.deepEqual(get(b, 'right wall').outline, [[0, 500], [750, 500], [750, 0], [850, 0], [850, 2100], [0, 2100]]);
  assert.deepEqual(toRoom(get(b, 'niche, back'), [0, 0]).map(v => +v.toFixed(3)), [1590, -200, 1201.8]);
  assert.ok(b.surfaces.every(s => s.wet));
  assert.deepEqual(joins(b).filter(x => !/niche/.test(x)), ['back wall > left wall: inside', 'back wall > right wall: inside', 'left wall > front of the tub: inside', 'right wall > front of the tub: inside']);
  tiled(b, 4);
  says(make<Tub>('tub', { height: 400 }), /higher than the rim/);
  says(make<Tub>('tub', { walls: { back: true, left: false, right: false }, niches: [{ wall: 'right', across: 200, up: 1200, width: 300, height: 400, depth: 90 }] }), /no right wall/);
});

test('steps rise by the same amount from edge to edge, also when the treads fall', () => {
  const b = build(make<Steps>('steps', { width: 1200, count: 3, rise: 180, tread: 300, landing: 900, fall: 2 }));
  assert.deepEqual(b.surfaces.map(s => s.name.slice(2)), ['riser 1', 'tread 1', 'riser 2', 'tread 2', 'riser 3', 'landing']);
  // A tread falls 6 over 300, so the riser behind it is that much lower.
  near(net(b, 'riser 1'), 1200 * 180, '', 1); near(net(b, 'riser 2'), 1200 * 174, '', 1);
  near(net(b, 'tread 1'), 1200 * 300 * Math.hypot(1, 0.02), '', 1); near(net(b, 'landing'), 1200 * 900 * Math.hypot(1, 0.02), '', 1);
  near(toRoom(get(b, 'landing'), [0, 0])[2], 540);
  assert.deepEqual(joins(b), ['riser 1 > tread 1: outside', 'riser 2 > tread 2: outside', 'riser 3 > landing: outside', 'tread 1 > riser 2: inside', 'tread 2 > riser 3: inside']);
  assert.ok(b.surfaces.every(s => s.outdoors));
  tiled(b, 3);
  assert.equal(build(make<Steps>('steps', { count: 3 })).surfaces.length, 5, 'without a landing the last riser ends at the floor that is there');
  says(make<Steps>('steps', { count: 2.5 }), /1 to 40/);
});

test('a column has a face on every side', () => {
  const b = build(make<Block>('block', { width: 600, depth: 400, height: 2000, up: 100, faces: { front: true, back: true, left: true, right: true, top: true } }));
  near(b.surfaces.reduce((t, s) => t + area(tileable(s)), 0), 2 * (600 + 400) * 2000 + 600 * 400, '', 1);
  assert.equal(joins(b).length, 8);
  assert.ok(joins(b).every(x => x.endsWith('outside')));
  // Every face looks away from the middle.
  for (const s of b.surfaces) { const p = toRoom(s, s.outline[0]), q = toRoom(s, s.outline[0], 1), m = [300, 200, 1100]; assert.ok(p.reduce((t, v, i) => t + (v - m[i]) * (q[i] - v), 0) > 0, s.name); }
  tiled(b, 8);
  says(make<Block>('block', { faces: { front: false, back: false, left: false, right: false, top: false } }), /at least one face/);
});

test('walls stand round a floor of any shape, turned and sloped', () => {
  const floor = newSurface('floor', 'Hall', 'floor', 1, 1);
  floor.outline = [[0, 0], [3000, 0], [2900, 2000], [1500, 2600], [0, 2000]];
  floor.place = { x: 500, y: 700, z: 0, turnDeg: 25, tiltDeg: Math.atan(0.02) * 180 / Math.PI };
  const job = jobOf([floor]), walls = wallsRound(job, floor, 1000);
  assert.equal(walls.length, 5);
  job.surfaces = [floor, ...walls];
  assert.deepEqual(checkJob(job).surfaces, job.surfaces);
  const found = meetings(job);
  assert.equal(found.filter(m => m.one.surface === floor && m.corner === 'inside').length, 5);
  assert.equal(found.filter(m => m.one.surface !== floor).length, 5, 'each wall meets the next');
  assert.equal(outsides(job).length, 0);
  // Level at the top, 1000 above the highest place of the floor: 2600 up a slope of 2%.
  for (const w of walls) for (const p of w.outline.slice(2)) near(toRoom(w, p)[2], 1000 + 2600 * 0.02 / Math.hypot(1, 0.02), w.name);
  assert.deepEqual(wallsRound(job, floor, 1000), [], 'sides that have a wall are left alone');
  // The same when the outline was drawn the other way round.
  const back = { ...floor, outline: [...floor.outline].reverse() };
  assert.deepEqual(new Set(wallsRound(jobOf([back]), back, 1000).map(w => JSON.stringify(w.place))), new Set(walls.map(w => JSON.stringify(w.place))));
});

test('a new space starts clear of the others', () => {
  const job = jobOf([]);
  assert.equal(freePlace(job).x, 0);
  job.surfaces = build(make<Room>('room', { width: 3010 })).surfaces;
  assert.equal(freePlace(job).x, 4100);
  // 3010 mm is 118.5 in: up to 10 ft, and 3 ft on.
  assert.equal(freePlace({ ...job, units: 'in' }).x, 13 * 304.8);
});

test('a room with walls all round can be looked into: only a wall seen from behind is left out', () => {
  const job = jobOf(build(make<Room>('room', { walls: { back: true, left: true, right: true, front: true } })).surfaces), { scene } = buildScene(job, false);
  const seen = (x: number, y: number) => { openTowards(scene, job, { x, y, z: 3000 }); return scene.children.filter(o => o.visible && o.name.endsWith('/bare')).map(o => o.name.slice(2, -5)); };
  assert.deepEqual(seen(1500, -5000), ['floor', 'right-wall', 'back-wall', 'left-wall']);
  assert.deepEqual(seen(-2000, 2000), ['floor', 'front-wall', 'right-wall']);
  assert.equal(seen(1500, -1000).length, 5, 'from inside, all of them');
});

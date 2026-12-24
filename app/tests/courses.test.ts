// Rows of tile that meet at the corners of a room, as worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openProblems } from '../src/core/checks.ts';
import { alsoOn, courseProblems, courses, lineUp } from '../src/core/courses.ts';
import { rect } from '../src/core/geometry.ts';
import { newId, type BorderLayer, type FieldLayer, type Job, type Layer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newBorder, newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { shower } from '../samples/walk-in-shower.ts';

const near = (a: number, b: number, tolerance = 1e-6) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
/** Two walls at a right angle; the right one stands 70 lower. Rows of 98 with joints of 2 repeat every 100. */
function room(): Job {
  const job = newJob('j', 'J', 'mm');
  job.materials.push({ ...newMaterial('tile'), id: 't', name: 'T', size: [198, 98] });
  const back = newSurface('back', 'Back', 'wall', 1000, 2000), right = newSurface('right', 'Right', 'wall', 800, 2070), floor = newSurface('floor', 'Floor', 'floor', 1000, 800);
  right.place = { ...right.place, x: 1000, z: -70, turnDeg: -90 }; floor.place = { ...floor.place, y: -800 };
  job.surfaces = [back, right, floor];
  job.layers = [{ ...newField('f', 'Rows', 'back', 't'), joint: 2, origin: [0, 10] }];
  return job;
}
const on = (job: Job, id: string) => job.surfaces.find(s => s.id === id)!;
const copy = (job: Job, l: Layer, ...ids: string[]) => alsoOn(job, l, ids.map(id => on(job, id)), taken => newId(l.id, taken));

test('tile laid on the next wall keeps its height in the room', () => {
  const job = room(), [right, floor] = copy(job, job.layers[0], 'right', 'floor') as FieldLayer[];
  assert.deepEqual([right.id, right.surface, right.origin], ['f-2', 'right', [0, 80]]); // 10 up from 0 is 80 up from -70
  assert.deepEqual([floor.id, floor.origin, floor.region], ['f-3', [0, 10], null], 'a floor has no height to keep');
  const both = { ...job, layers: [...job.layers, right] };
  assert.deepEqual(courseProblems(both, on(both, 'back')), []);
  // Every level edge of tile on one wall is an edge on the other.
  const edges = (id: string) => new Set(layoutSurface(both, id).layers[0].pieces.filter(p => !p.cut).map(p => Math.round(toRoom(on(both, id), p.whole[0])[2])));
  const [a, b] = [edges('back'), edges('right')]; assert.ok(a.size > 15); assert.deepEqual([...a].filter(z => !b.has(z)), []);
});

test('rows that do not meet are reported by how much, and moved the shorter way', () => {
  const job = room(); job.layers.push({ ...job.layers[0], id: 'g', name: 'Side', surface: 'right', origin: [5, 0] } as FieldLayer);
  // Joints at 10 and at -70 here, so 30 up or 20 down is nearest: 20.
  const said = courseProblems(job, on(job, 'back')); assert.equal(said.length, 1); assert.match(said[0], /^Rows: its rows do not meet those on Right\. They are 20 mm apart/);
  assert.match(openProblems(job, on(job, 'right'), null, []).join(), /Side: its rows do not meet those on Back/);
  const next = lineUp(job, job.layers[0]);
  assert.deepEqual((next[1] as FieldLayer).origin, [5, -20]); assert.equal(next[0], job.layers[0]);
  assert.deepEqual(courseProblems({ ...job, layers: next }, on(job, 'back')), []);
  // Turned the other way round, the wall asked from stays and this one moves.
  assert.deepEqual((lineUp(job, job.layers[1])[0] as FieldLayer).origin, [0, 30]);
  // A row of another height, or rows that stand upright, are not compared.
  for (const more of [{ joint: 3 }, { rotationDeg: 90 }, { pattern: { type: 'herringbone' } }]) assert.deepEqual(courseProblems({ ...job, layers: [job.layers[0], { ...job.layers[1], ...more } as Layer] }, on(job, 'back')), []);
  // Nor is a panel that does not reach the corner.
  assert.deepEqual(courseProblems({ ...job, layers: [{ ...job.layers[0], region: rect(100, 100, 500, 500) } as Layer, job.layers[1]] }, on(job, 'back')), []);
});

test('tile turned a quarter has its rows from the other side of the tile', () => {
  const job = room(), at = (more: Partial<FieldLayer>) => courses(job, { ...job.layers[0], pattern: { type: 'grid' }, ...more } as Layer);
  assert.deepEqual(at({}), { pitch: 100, z: 9 }); assert.deepEqual(at({ rotationDeg: 180 }), { pitch: 100, z: 11 }); assert.deepEqual(at({ rotationDeg: 90 }), { pitch: 200, z: 9 });
  assert.equal(at({ rotationDeg: 30 }), null); assert.equal(at({ surface: 'floor' }), null);
});

test('a level strip runs on at its height on every wall of a shower', () => {
  const job = newJob('j', 'J', 'in'), built = buildShower({ ...newShower('in', 2), bench: null, niches: [] });
  assert.deepEqual(built.problems, []); job.surfaces = built.surfaces;
  const walls = job.surfaces.filter(s => /wall/.test(s.id)); assert.equal(walls.length, 3);
  const { layer } = newBorder('strip', 'Strip', walls[0].id, job.materials[0], job.materials, 'grout-white');
  const first: BorderLayer = { ...layer, strip: { upright: false, at: 1200, span: [100, 500] } }, made = alsoOn({ ...job, layers: [first] }, first, walls.slice(1), taken => newId('strip', taken)) as BorderLayer[];
  const z = (l: BorderLayer) => toRoom(on(job, l.surface), [0, l.strip!.at])[2];
  assert.equal(new Set(made.map(l => l.id)).size, 2);
  for (const l of made) { near(z(l), z(first), 1e-5); assert.equal(l.strip!.span, null); }
});

test('the rows of the shower sample meet all round, the bench included, and are brought back after a wall moves', () => {
  const job = shower();
  for (const s of job.surfaces) assert.deepEqual(courseProblems(job, s), [], s.name);
  const off = { ...job, layers: job.layers.map(l => l.surface === 'shower-left-wall' ? { ...l, origin: [0, 0] } as Layer : l) }, back = off.layers.find(l => l.surface === 'shower-back-wall')!;
  off.surfaces = off.surfaces.map(s => s.id === 'shower-left-wall' ? { ...s, place: { ...s.place, z: s.place.z + 40 } } : s);
  assert.ok(off.surfaces.some(s => courseProblems(off, s).length));
  const next = { ...off, layers: lineUp(off, back) };
  for (const s of next.surfaces) assert.deepEqual(courseProblems(next, s), [], s.name);
});

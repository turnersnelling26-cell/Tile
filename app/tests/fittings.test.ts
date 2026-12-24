// Fittings that need a hole in a counter or a floor, plates that have to cover their holes, and sinks in a countertop that is no surface of the job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { layoutSurface } from '../src/core/layout.ts';
import { openProblems } from '../src/core/checks.ts';
import { readJob, writeJob, type Job, type Thing } from '../src/core/job.ts';
import { circle, roundOf } from '../src/core/round.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { cutHole, fittingProblems, holeFor, holeId, holeState, newThing, onSurface, PIPES, turned } from '../src/core/things.ts';
import { toRoom } from '../src/core/surface.ts';
import { drawn, partsOf } from '../src/view/things.ts';

const IN = 25.4, near = (a: number, b: number, off = 0.01) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`);
/** A tiled wall along y = 0, a tiled counter 600 deep at 900 and a tiled floor. Tile and mortar are 11 thick, with 3 left open at openings. */
function room(): Job {
  const job = newJob('r', 'R', 'mm'), wall = newSurface('wall', 'Wall', 'wall', 2000, 2400), counter = newSurface('counter', 'Counter', 'countertop', 2000, 600), floor = newSurface('floor', 'Floor', 'floor', 2000, 2000);
  counter.place = { x: 0, y: -600, z: 900, turnDeg: 0, tiltDeg: 0 }; floor.place.y = -2000;
  Object.assign(job.materials[0], { thickness: 8 });
  job.surfaces = [wall, counter, floor]; job.layers = job.surfaces.map(s => ({ ...newField(`${s.id}-tile`, 'Tile', s.id), bed: 3, edgeJoint: 3 }));
  return job;
}
const boxOf = (parts: { geometry: import('three').BufferGeometry }[]) => { const all = new Box3(); for (const { geometry: g } of parts) { g.computeBoundingBox(); all.union(g.boundingBox!); } return all; };

test('a faucet and a toilet stand on the tile, and their holes are cut in what they stand on', () => {
  const job = room(), [, counter, floor] = job.surfaces, tap = newThing(job, 'faucet', counter), wc = newThing(job, 'toilet', floor);
  near(tap.at.z, 911); near(wc.at.z, 11);
  const a = holeFor(job, tap)!, b = holeFor(job, wc)!, [p, q] = [roundOf(a.opening)!, roundOf(b.opening)!];
  assert.deepEqual([a.surface.id, b.surface.id], ['counter', 'floor']); near(p.d, 1.375 * IN); near(q.d, 4 * IN);
  // The faucet is 4 in wide and 8 deep in the middle of 2000 x 600: its post is 28/202 of the depth out from its back.
  near(p.at[1], 300 + 4 * IN - 8 * IN * 28 / 202); near(q.at[0], 1000); near(q.at[1], 1000 + 14 * IN - 28 * IN * 305 / 711); // 12 in out from the back of the toilet
  const next = { ...job, things: [tap, wc] }; next.surfaces = cutHole(next, tap); next.surfaces = cutHole(next, wc);
  assert.deepEqual(readJob(writeJob(next)), next); assert.deepEqual(next.things.map(t => holeState(next, t)), ['here', 'here']); assert.deepEqual(next.surfaces.flatMap(s => fittingProblems(next, s)), []);
  assert.equal(holeFor(job, { ...tap, at: { ...tap.at, z: 1200 } }), null, 'up in the air');
  // Turned round, the hole is on the other side of its middle.
  near(roundOf(holeFor(job, turned(tap, 180))!.opening)!.at[1], 300 - 4 * IN + 8 * IN * 28 / 202);
});

test('the pipe is where the plate of the fitting is drawn, and as wide as said', () => {
  // Read from the shapes themselves: the part of each fitting that lies on the wall or counter.
  for (const kind of ['shower-head', 'shower-valve', 'tub-spout', 'hand-shower', 'faucet'] as const) {
    const parts = drawn(kind)!, all = boxOf(parts), w = all.max.x - all.min.x, h = all.max.y - all.min.y, d = all.max.z - all.min.z, pipe = PIPES[kind]!, x = all.min.x + pipe.x * w, y = all.min.y + pipe.y * h, z = (pipe.out ?? 0) * d;
    const plate = parts.map(p => boxOf([p])).find(b => (pipe.out === undefined ? b.min.z < 0.001 : b.min.y < 0.001) && Math.abs((b.min.x + b.max.x) / 2 - x) < 0.0005 && (pipe.out === undefined ? Math.abs((b.min.y + b.max.y) / 2 - y) < 0.002 : Math.abs((b.min.z + b.max.z) / 2 - z) < 0.0005));
    assert.ok(plate, kind); near((plate.max.x - plate.min.x) * 1000, pipe.plate! * w * 1000, 0.5);
  }
});

test('a plate that would leave its hole open to view is named, and so is a hole left behind', () => {
  const job = room(), wall = job.surfaces[0], t: Thing = { ...newThing(job, 'shower-valve', wall), size: [110, 76, 110] }, at = roundOf(holeFor(job, t)!.opening)!.at;
  const withHole = (d: number): Job => ({ ...job, things: [t], surfaces: job.surfaces.map(s => s === wall ? { ...s, openings: [{ id: holeId(t), name: 'Valve', type: 'pipe' as const, outline: circle(at, d) }] } : s) }), told = (j: Job) => fittingProblems(j, j.surfaces[0]);
  // The plate is 110. The tile stops 3 short of the hole and has to be covered by 3.175 all round: 110 - 6 - 6.35 = 97.65.
  assert.deepEqual(told(withHole(97.6)), []);
  assert.deepEqual(told(withHole(98)), ['Shower valve: its plate is about 110 mm across, and the hole in the tile 104 mm with the gap round it. The plate has to cover it by at least ≈ 3.2 mm all round.']);
  const bad = withHole(98); assert.ok(openProblems(bad, bad.surfaces[0], layoutSurface(bad, 'wall'), []).some(p => /its plate is about/.test(p)));
  const away = { ...withHole(90), things: [{ ...t, at: { ...t.at, x: t.at.x + 50 } }] }; assert.match(told(away)[0], /^Shower valve was moved or changed, and its hole here was not/);
  assert.deepEqual(told({ ...withHole(98), things: [] }), []); // a hole without a fitting is just a hole
});

test('a quarter turn keeps the middle of a thing, and four bring it back', () => {
  const job = room(), t = newThing(job, 'tub', job.surfaces[2]), mid = (x: Thing) => toRoom({ ...job.surfaces[0], place: { ...x.at, turnDeg: x.turnDeg, tiltDeg: 90 } }, [x.size[0] / 2, 0], x.size[1] / 2);
  const one = turned(t, 90); mid(one).forEach((v, i) => near(v, mid(t)[i], 1e-4)); assert.equal(one.turnDeg, 90);
  const back = [1, 2, 3].reduce(x => turned(x, 90), one); assert.equal(back.turnDeg, 0); near(back.at.x, t.at.x, 1e-4); near(back.at.y, t.at.y, 1e-4);
  // A glass door swings on its hinges, at its left: half of its thickness is all that its corner moves by.
  const door = newThing(job, 'glass-door', job.surfaces[2]), open = turned(door, 90), half = door.size[1] / 2; near(open.at.x, door.at.x - half); near(open.at.y, door.at.y - half);
});

test('a countertop is open where a sink hangs in it, and nowhere else', () => {
  const kind = 'box' as const, size: Thing['size'] = [1000, 600, 30], sink = { from: 200, to: 700, low: -190, rim: 33, near: 100, far: 500 };
  /** Area of what faces up at the top, in mm². */
  const top = (sinks: (typeof sink)[]) => { const g = partsOf({ kind, size }, sinks)[0].geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), ix = g.index!; let sum = 0;
    for (let i = 0; i < ix.count; i += 3) { const [a, b, c] = [0, 1, 2].map(k => ix.getX(i + k)); if (n.getY(a) > 0.999 && n.getY(b) > 0.999 && n.getY(c) > 0.999) sum += Math.abs((p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)) - (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a))) / 2 * 1e6; } return sum; };
  const cut = partsOf({ kind, size }, [sink])[0].geometry, b = boxOf([{ geometry: cut }]);
  [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].forEach((v, i) => near(v * 1000, [0, 0, 0, 1000, 30, 600][i], 0.01));
  // The rim of 12 lies on it: 476 x 376 is open. The edges are eased by 1.5, inside the hole too.
  near(top([sink]), 997 * 597 - 479 * 379, 5);
  near(top([]), top([{ ...sink, rim: 300 }]), 1); // a sink that is not at its top is only inside the box
  const job = room(), counter = { ...newThing(job, 'counter', job.surfaces[0]), id: 'top' }, bowl = { ...newThing(job, 'sink'), at: { x: counter.at.x + 50, y: -80, z: counter.at.z + counter.size[2] - 8.875 * IN } };
  assert.equal(holeFor({ ...job, surfaces: [] }, bowl), null); assert.ok(Math.abs(onSurface(job.surfaces[0], [bowl.at.x, bowl.at.y, bowl.at.z])[2] - 80) < 0.01);
});

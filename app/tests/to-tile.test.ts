// Pipes set to the tile, tile run to the rim of the tub, and what counts as a narrow piece beside a round hole or a corner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isNarrow, narrowPieces } from '../src/core/checks.ts';
import { fixtureProblems, startWish, chooseFixtures } from '../src/core/fixtures.ts';
import { bounds, poly, subtract, type Point } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job, type Material } from '../src/core/job.ts';
import { layoutSurface, withoutTongues, type Piece } from '../src/core/layout.ts';
import { pipesToTile, pipeWords, REACH } from '../src/core/pipes.ts';
import { circle, roundOf } from '../src/core/round.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { cutHole, newThing } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { overRim, tileToRim } from '../src/install/torim.ts';
import { catalog } from '../server/catalog.ts';
import { layTile } from '../server/tools.ts';

const tub = (tile = 'charcoal-matte-12x24', change: object = {}): Job => { const job = startedJob('t', 'T', 'in'); return layTile({ ...job, surfaces: buildSpace({ name: 'Tub', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('tub', 'in'), ...change } as never }).surfaces }, { surfaces: 'walls', tile }).job; };
const at = (job: Job, id: string): Point => { const o = job.surfaces.flatMap(s => s.openings).find(o => o.id === `for-${id}`)!; return roundOf(o)!.at; };
const red = (job: Job, id: string) => narrowPieces(job, layoutSurface(job, id)).length;
/** A valve and a spout over each other on the left wall, with the valve `up` over the foot of the wall and `right` from its left end. */
function piped(right: number, up: number, tile?: string): { job: Job; wall: string; valve: string; spout: string } {
  let job = tub(tile); const wall = job.surfaces.find(s => /left wall/.test(s.name))!.id, ids: string[] = [];
  for (const [kind, y] of [['shower-valve', up], ['tub-spout', up - inches(20)]] as const) {
    const t = newThing(job, kind, job.surfaces.find(s => s.id === wall)!); job = { ...job, things: [...job.things, t] }; job = { ...job, surfaces: cutHole(job, t) };
    // From where a new one stands to where the test wants it; the left wall runs along the y axis of the room.
    const [x0, y0] = at(job, t.id), next = { ...t, at: { ...t.at, y: t.at.y + right - x0, z: t.at.z + y - y0 } }; job = { ...job, things: job.things.map(x => x === t ? next : x) }; job = { ...job, surfaces: cutHole(job, next) }; ids.push(t.id);
  }
  return { job, wall, valve: ids[0], spout: ids[1] };
}
const tile = { shape: 'rectangle', size: [304.8, 101.6] } as unknown as Material;
const piece = (outer: Point[], hole?: [Point, number]): Piece => { const whole: Point[] = [[0, 0], [304.8, 0], [304.8, 101.6], [0, 101.6]], [shape] = hole ? subtract([poly(outer)], [poly(circle(...hole))]) : [poly(outer)]; return { tile: 't', material: tile, whole, shape, area: 0, cut: true }; };
const WHOLE: Point[] = [[0, 0], [304.8, 0], [304.8, 101.6], [0, 101.6]];

test('a hole over the edge of a tile leaves it wide, and a hole that leaves a thin neck or leg does not', () => {
  for (const d of [31.75, 60, 101.6]) for (const dy of [0, 1.5, 5]) assert.equal(isNarrow(piece(WHOLE, [[152.4, 101.6 + dy], d]), 25.4), false, `${d} mm wide, middle ${dy} over the edge`);
  assert.equal(isNarrow(piece(WHOLE, [[152.4, 70], 40]), 25.4), true, '11.6 mm of tile over the hole'); assert.equal(isNarrow(piece(WHOLE, [[152.4, 50.8], 70]), 25.4), true, '15.8 mm on both sides');
  assert.equal(isNarrow(piece(WHOLE, [[60, 101.6], 100]), 25.4), true, 'a leg of 10 mm at the end of the tile'); assert.equal(isNarrow(piece([[0, 0], [304.8, 0], [304.8, 20], [0, 20]]), 25.4), true, 'a strip');
});
test('a tongue thinner than a joint does not count, one that is thicker and a thin strip do', () => {
  const step = (t: number) => piece([[0, 0], [304.8, 0], [304.8, 90], [250, 90], [250, 90 + t], [0, 90 + t]]), low = (t: number) => piece([[0, 0], [250, 0], [250, 90], [304.8, 90], [304.8, 90 + t], [0, 90 + t]]);
  assert.equal(isNarrow(step(0.5), 25.4), false); assert.equal(isNarrow(low(0.5), 25.4), false); assert.equal(isNarrow(low(10), 25.4), true); assert.equal(isNarrow(piece([[0, 0], [304.8, 0], [304.8, 1], [0, 1]]), 25.4), true);
  assert.equal(bounds([withoutTongues(low(0.5)).shape.outer]).x1 < 252, true); const plain = piece([[0, 0], [100, 0], [100, 101.6], [0, 101.6]]); assert.equal(withoutTongues(plain), plain);
  // One straight cut along the edge of the notch, whichever way the tongue points, and nothing off the rest.
  assert.deepEqual(bounds([withoutTongues(low(0.5)).shape.outer]), { x0: 0, y0: 0, x1: 250, y1: 90.5 }); assert.equal(withoutTongues(low(0.5)).shape.outer.length, 4); const up = piece([[0, 0], [100, 0], [100, 200], [98.8, 200], [98.8, 80], [0, 80]]); assert.deepEqual(bounds([withoutTongues(up).shape.outer]), { x0: 0, y0: 0, x1: 100, y1: 80 });
  // The point of an angled cut is no tongue, also on a piece with a notch elsewhere.
  const point = piece([[0, 0], [300, 0], [0, 40]]), notched = piece([[0, 0], [300, 0], [60, 32], [60, 20], [0, 20]]); assert.equal(withoutTongues(point), point); assert.equal(withoutTongues(notched), notched);
});

test('valve and spout go the shortest way to where their holes leave no narrow piece, and stay over each other', () => {
  const base = tub(), wall = base.surfaces.find(s => /left wall/.test(s.name))!, rows = layoutSurface(base, wall.id).layers[0].pieces.map(p => bounds([p.whole])), joint = rows.find(b => b.y0 > 400 && b.y0 < 1000)!;
  // The middle of a 4 in hole 2 3/4 in over a joint: 3/4 in of tile is left under it.
  const { job, valve, spout } = piped(inches(15), joint.y0 + inches(2.75)), was = red(job, wall.id), done = pipesToTile(job)!;
  assert.ok(was >= 1); assert.equal(done.now, 0); assert.equal(red(done.job, wall.id), 0); assert.ok(done.was >= 1);
  const [a, b, c] = [at(job, valve), at(done.job, valve), at(done.job, spout)]; assert.ok(Math.abs(b[0] - c[0]) < 0.1, 'still over each other'); assert.ok(Math.abs(b[0] - a[0]) <= REACH + 0.1 && Math.abs(b[1] - a[1]) <= REACH + 0.1);
  assert.deepEqual(done.job.layers, job.layers, 'the tile stays'); assert.deepEqual(readJob(writeJob(done.job)), done.job); assert.match(pipeWords(job, done.moved), /in (to the (left|right)|up|down)/);
  assert.equal(pipesToTile(done.job), null, 'nothing left to do'); assert.equal(pipesToTile(job, new Set(['another'])), null, 'only what is asked for');
  // Worked out by hand: with the hole on the joint, or 6 in from it, every piece keeps 2 in and more.
  const moved = (b[1] - a[1]) / 25.4, off = Math.abs(moved + 2.75 - 1 / 16); assert.ok(moved === 0 ? Math.abs(b[0] - a[0]) > 1 : off < 0.2 || Math.abs(moved - 3) < 0.5, `moved ${moved} in`);
});
test('new fittings are placed by the tile, and one that somebody has placed stays', () => {
  const job = tub('white-gloss-3x6'), wish = { ...startWish(job), finish: 'chrome' as const }, plan = chooseFixtures(job, catalog(), wish), again = chooseFixtures(plan.job, catalog(), wish);
  assert.deepEqual(again.job.things, plan.job.things); assert.deepEqual(again.notes, []);
  const valve = plan.job.things.find(t => t.kind === 'shower-valve')!, mine = { ...plan.job, things: plan.job.things.map(t => t === valve ? { ...t, at: { ...t.at, z: t.at.z + 40 } } : t) };
  assert.equal(chooseFixtures(mine, catalog(), wish).job.things.find(t => t.id === valve.id)!.at.z, valve.at.z + 40);
  // The valve stands where somebody put it; a new head and spout stay in line with it.
  const alone = { ...job, things: [{ ...newThing(job, 'shower-valve', job.surfaces.find(s => /left wall/.test(s.name))!) }] }, rest = chooseFixtures(alone, catalog(), wish).job, line = rest.things.filter(t => /shower|spout/.test(t.kind)).map(t => at(rest, t.id)[0]);
  assert.equal(line.length, 3); assert.ok(line.every(x => Math.abs(x - line[0]) < 0.1), line.join());
  assert.deepEqual(chooseFixtures(job, catalog(), { ...wish, holes: false }).notes, [], 'without holes there is nothing to suit');
});

test('the tile runs to the rim of the tub, down or up, and nothing else moves', () => {
  const job = tub(undefined, { niches: [{ wall: 'back', across: inches(20), up: inches(44), width: inches(14), height: inches(12), depth: inches(3.5) }], past: inches(4) }), stood = (high: number): Job => { const t = newThing(job, 'tub'); return { ...job, things: [{ ...t, size: [t.size[0], t.size[1], inches(high)] }] }; };
  assert.equal(overRim(job), null, 'no tub'); assert.equal(overRim(stood(20)), null, 'it meets'); assert.equal(tileToRim(stood(20)).surfaces, stood(20).surfaces);
  for (const high of [16, 23]) {
    const was = stood(high), done = tileToRim(was); assert.ok(overRim(was)); assert.equal(overRim(done), null); assert.deepEqual(fixtureProblems(done), []); assert.deepEqual(readJob(writeJob(done)), done);
    assert.deepEqual(done.layers, was.layers); assert.deepEqual(done.surfaces.map(s => [s.place, s.openings, s.edges]), was.surfaces.map(s => [s.place, s.openings, s.edges]));
    const back = (j: Job) => bounds([j.surfaces.find(s => /back wall/.test(s.name))!.outline]), side = (j: Job) => j.surfaces.find(s => /left wall/.test(s.name))!.outline;
    assert.ok(Math.abs(back(done).y0 - inches(high - 20)) < 0.1); assert.equal(back(done).y1, back(was).y1); assert.equal(Math.min(...side(done).map(p => p[1])), Math.min(...side(was).map(p => p[1])), 'past the tub it still ends at the floor');
  }
  const low = piped(inches(15), inches(24)), t = newThing(low.job, 'tub'); assert.throws(() => tileToRim({ ...low.job, things: [...low.job.things, { ...t, size: [t.size[0], t.size[1], inches(26)] }] }), /lower than the rim of the tub/);
});

test('the pieces of a wall over a curb are drawn without the tongue that a joint just over it would leave', () => {
  const job = readJob(readFileSync(new URL('./fixtures/marble-curb-as-drawn.json', import.meta.url), 'utf8'));
  for (const id of ['shower-left-wall', 'shower-right-wall']) for (const p of layoutSurface(job, id).layers[0].pieces) assert.ok(p.shape.outer.length <= 4 || p.shape.outer.length > 12 /* round a pipe */, `${id} ${p.tile}: ${p.shape.outer.length} corners`);
});

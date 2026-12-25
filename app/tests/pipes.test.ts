// Round holes for pipes and valves: how they are kept, cut, listed and measured, and the holes that sinks and shower fittings ask for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh } from 'three';
import { area, bounds, type Point, type Ring } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { circle, holeRing, newHole, roundOf } from '../src/core/round.ts';
import { meetings, sidesOf } from '../src/core/sides.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { baseboards, cutHole, dragged, holeFor, holeId, holeState, newThing, onSurface, sinksIn } from '../src/core/things.ts';
import { toRoom } from '../src/core/surface.ts';
import { packageHtml, sheets } from '../src/install/package.ts';
import { cutSvg, smallNotches, unlabelled } from '../src/install/sheet.ts';
import { refit } from '../src/install/refit.ts';
import { placed, siteSizes, stations } from '../src/install/setout.ts';
import { surfaceCuts } from '../src/make/cutlist.ts';
import { buildScene } from '../src/view/scene.ts';
import { shower } from '../samples/walk-in-shower.ts';
import { addThings } from './upgrade.ts';

const IN = 25.4, near = (a: number, b: number, off = 0.01) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`);
/** A wall of 610 x 205 with four tiles of 300 x 100, 5 mm joints and an edge gap of 5 round openings: tiles start at 0 and 305 across, 0 and 105 up. */
function wall(at: Point, d: number, more: Partial<FieldLayer> = {}): Job {
  const job = newJob('t', 'T', 'mm');
  job.surfaces = [{ ...newSurface('w', 'Wall', 'wall', 615, 215), openings: [newHole('p', 'Valve', at, d)] }];
  Object.assign(job.materials[0], { size: [300, 100], thickness: 8 });
  job.layers = [{ ...newField('f', 'Field', 'w'), pattern: { type: 'grid' }, joint: 5, edgeJoint: 5, origin: [5, 5], ...more }];
  return job;
}
const cutsOf = (job: Job) => surfaceCuts(job, job.surfaces[0], layoutSurface(job, 'w')).cuts;

test('a round hole is a circle of the size asked, and stops being one when it is stretched', () => {
  const o = newHole('p', 'Pipe', [100, 50], 32), b = bounds([o.outline]);
  [b.x0, b.y0, b.x1, b.y1].forEach((v, i) => near(v, [84, 34, 116, 66][i], 0.001));
  near(area([{ outer: o.outline, holes: [] }]), Math.PI * 16 ** 2, 3); // 48 corners take off 0.3%
  assert.deepEqual(roundOf(o), { at: [100, 50], d: 32 });
  assert.equal(roundOf({ ...o, outline: o.outline.map(([x, y]) => [x * 2, y]) }), null);
  assert.equal(roundOf({ ...o, type: 'fixture' }), null);
  // A level square of that kind is a hole for a pipe too, any other shape is not.
  assert.deepEqual(roundOf(newOpening('q', 'Q', 'pipe', 0, 0, 10, 10)), { at: [5, 5], d: 10, square: true }); assert.equal(roundOf(newOpening('q', 'Q', 'pipe', 0, 0, 10, 12)), null); assert.equal(roundOf(newOpening('q', 'Q', 'fixture', 0, 0, 10, 10)), null);
  assert.equal(roundOf({ type: 'pipe', outline: [[5, 0], [10, 5], [5, 10], [0, 5]] }), null, 'not one that stands on a corner');
});

test('a square hole is cut, listed and measured as a square, and is still the hole of a pipe', () => {
  const square = (at: Point, d: number): Job => { const job = wall(at, d); job.surfaces[0].openings[0].outline = holeRing({ at, d, square: true }); return job; };
  // 60 wide and 5 larger all round, with its middle 150 and 50 from the corner of its tile.
  const inside = square([155, 55], 60), [c] = cutsOf(inside).filter(c => c.shape.holes.length); assert.equal(c.kind, 'hole'); assert.deepEqual(c.rounds, []); const h = bounds([c.shape.holes[0]]); assert.equal(c.shape.holes[0].length, 4); [h.x0, h.y0, h.x1, h.y1].forEach((v, i) => near(v, [115, 15, 185, 85][i]));
  const html = packageHtml(inside, 'x'); assert.match(html, /Valve, to its middle/); assert.match(html, /60 mm square|60 square/); assert.match(html, /Hole 70 × 70, 115 from the left and 15 from the bottom/);
  // On the joint between two tiles each gets a notch, the same one turned half round.
  const [notch, ...none] = cutsOf(square([307.5, 55], 60)).filter(c => c.kind !== 'straight'); assert.deepEqual([notch.kind, notch.pieces.length, none.length], ['notch', 2, 0]);
  // The hole is 70 with its gap, and the joint of 5 lies in its middle: 32.5 deep in each tile, from 15 to 85 up. Too small for sizes on the drawing, so they are in words.
  const said = smallNotches(notch, 'mm'); assert.equal(said.length, 1); assert.match(said[0].words, /^Notch 70 wide and 32\.5 deep in the (left|right) edge, 15 from the bottom end\.$/); assert.equal(said[0].sides.length, 3); assert.deepEqual(unlabelled(notch).map(Math.round), [15, 15], 'only what is left above and below it'); assert.ok(!cutSvg(notch, 'mm').includes('>32.5<')); assert.ok(packageHtml(square([307.5, 55], 60), 'x').includes(said[0].words));
  // Corners of a tile, each named as it is seen from the front, and whichever way round it is drawn.
  const tile: Ring = [[0, 0], [300, 0], [300, 100], [0, 100]], cut = (outer: Ring) => smallNotches({ shape: { outer, holes: [] }, tile, kind: 'notch' }, 'mm').map(x => x.words);
  assert.deepEqual(cut([[40, 0], [300, 0], [300, 100], [0, 100], [0, 30], [40, 30]]), ['Notch 40 wide and 30 high out of the lower left corner.']); assert.deepEqual(cut([[0, 0], [300, 0], [300, 80], [250, 80], [250, 100], [0, 100]]), ['Notch 50 wide and 20 high out of the upper right corner.']);
  assert.deepEqual(cut([[0, 0], [100, 0], [100, 20], [160, 20], [160, 0], [300, 0], [300, 100], [0, 100]].reverse() as Ring), ['Notch 60 wide and 20 deep in the bottom edge, 100 from the left end.']);
  assert.deepEqual(sidesOf(inside.surfaces[0]).map(x => x.opening), [null, null, null, null], 'no sealant or trim is asked for at its sides'); assert.deepEqual(readJob(writeJob(inside)).surfaces[0].openings, inside.surfaces[0].openings);
  assert.deepEqual(siteSizes(inside.surfaces[0]).filter(x => x.check.startsWith('p ')).map(x => x.size), [155, 55, 60]);
});

test('a hole inside one tile is listed with its size and middle, as it is cut', () => {
  // The first tile starts at 5, 5. A pipe of 40 at 105, 45 leaves a hole of 40 + 2 x 5 = 50, its middle 100 from the left and 40 from the bottom of the tile.
  const job = wall([105, 45], 40), cuts = cutsOf(job);
  assert.deepEqual(cuts.map(c => [c.kind, c.pieces.length, ...c.size]), [['round', 1, 300, 100]]);
  const [{ at, d }] = cuts[0].rounds;
  near(at[0], 100); near(at[1], 40); near(d, 50);
  const hole = bounds(cuts[0].shape.holes); [hole.x0, hole.y0, hole.x1, hole.y1].forEach((v, i) => near(v, [75, 15, 125, 65][i], 0.1));
  assert.match(packageHtml(job, 'today'), /Hole 50 across\. Its middle, marked in red, is 100 from the left edge and 40 from the bottom edge of the whole tile\./);
});

test('a hole on a joint gives each tile its part of the circle, also when the middle lies off it', () => {
  // The upright joint runs from 305 to 310, the level one from 105 to 110: a pipe in the middle of the crossing takes a corner off all four tiles.
  const job = wall([307.5, 107.5], 60), cuts = cutsOf(job);
  assert.deepEqual(cuts.map(c => [c.kind, c.pieces.length]), [['round', 2], ['round', 2]]); // opposite tiles are one cut turned round, their neighbors its mirror image
  // The lower left tile is 300 x 100: the middle is 302.5 across and 102.5 up, 2.5 past both edges.
  const c = cuts.find(c => c.pieces.some(p => bounds([p.whole]).x0 < 6 && bounds([p.whole]).y0 < 6))!, first = c.pieces[0], low = bounds([first.whole]).y0 < 6;
  assert.ok(low); near(c.rounds[0].at[0], 302.5); near(c.rounds[0].at[1], 102.5); near(c.rounds[0].d, 70);
  const text = packageHtml(job, 'today');
  assert.match(text, /302\.5 from the left edge and 102\.5 from the bottom edge of the whole tile, so it lies off this tile/); assert.match(text, /2\.5 outside the left edge/);
  assert.doesNotMatch(text, /Short sides? not marked/); // the many short lines of the circle are not listed as sides
});

test('with another opening cut out as well, the tile still says where the round hole is, and a curve drawn by hand still needs a template', () => {
  const job = wall([105, 45], 40);
  job.surfaces[0].openings.push(newOpening('o', 'Outlet', 'outlet', 200, 0, 50, 50));
  assert.deepEqual(cutsOf(job).map(c => [c.kind, c.rounds.length]), [['round', 1]]);
  job.surfaces[0].openings[1].outline = circle([220, 50], 60);
  assert.deepEqual(cutsOf(job).map(c => c.kind), ['shaped']);
});

test('it is measured to its middle, on the sheet and on site, and corrected from those sizes', () => {
  const job = wall([105, 45], 40), s = job.surfaces[0];
  assert.deepEqual(placed(s, s.openings[0]), { left: 105, bottom: 45, width: 40, height: 40 });
  assert.deepEqual([stations(s, 0), stations(s, 1)], [[0, 105, 615], [0, 45, 215]]);
  assert.deepEqual(siteSizes(s).slice(-3).map(c => [c.what, c.size]), [['Valve, middle from the left', 105], ['Valve, middle from the bottom', 45], ['Valve, across', 40]]);
  job.site.sizes = [['p left', 120], ['p width', 50]].map(([check, measured]) => ({ surface: 'w', check: check as string, drawn: 0, measured: measured as number }));
  const r = roundOf(refit(job, s).surface.openings[0])!;
  near(r.at[0], 120); near(r.at[1], 45); near(r.d, 50);
});

test('it has no sides to choose sealant or trim for', () => {
  const job = wall([105, 45], 40);
  assert.equal(sidesOf(job.surfaces[0]).length, 4); assert.equal(meetings(job).length, 0);
});

/** A dry wall along y = 0 facing -y, tiled 11 mm thick, and a counter in front of it with its top at 900. */
function room(): Job {
  const job = newJob('r', 'R', 'mm'), back = newSurface('back', 'Back', 'wall', 2000, 2400), counter = newSurface('counter', 'Counter', 'countertop', 2000, 600);
  counter.place = { x: 0, y: -600, z: 900, turnDeg: 0, tiltDeg: 0 };
  Object.assign(job.materials[0], { thickness: 8 });
  job.surfaces = [back, counter]; job.layers = [{ ...newField('tile', 'Tile', 'back'), bed: 3 }];
  return job;
}

test('a fitting hangs on the face of the tile, and its hole is cut where its pipe is', () => {
  const job = room(), t = newThing(job, 'shower-valve', job.surfaces[0]);
  // 7 in wide in the middle of 2000, 44 in up, 3 + 8 off the wall, which faces -y.
  [t.at.x, t.at.y, t.at.z].forEach((v, i) => near(v, [1000 - 3.5 * IN, -11, 44 * IN][i]));
  assert.equal(holeState({ ...job, things: [t] }, t), 'none');
  const next = { ...job, things: [t], surfaces: cutHole(job, t) }, [o] = next.surfaces[0].openings;
  assert.deepEqual(roundOf(o), { at: [1000, 47.5 * IN], d: 4 * IN }); // its middle is 3 1/2 in above its foot
  assert.equal(holeState(next, t), 'here');
  assert.deepEqual(readJob(writeJob(next)), next);
  // Moved: the hole stays until asked, and keeps the size and name given to it.
  next.surfaces = next.surfaces.map(s => ({ ...s, openings: s.openings.map(o => ({ ...o, name: 'Mixer', outline: circle([1000, 47.5 * IN], 90) })) }));
  assert.equal(holeState(next, t), 'here');
  const moved = { ...t, at: { ...t.at, x: t.at.x + 100 } }, after = { ...next, things: [moved] };
  assert.equal(holeState(after, moved), 'elsewhere');
  const [again, ...rest] = cutHole(after, moved)[0].openings;
  assert.deepEqual([rest.length, again.name, roundOf(again)], [0, 'Mixer', { at: [1100, 47.5 * IN], d: 90 }]);
  // In the middle of the room there is no wall to cut, and nothing changes.
  const free = { ...t, at: { ...t.at, y: -700 } };
  assert.equal(holeFor(job, free), null); assert.equal(cutHole(job, free), job.surfaces);
  assert.equal(holeFor(job, { ...t, turnDeg: 180 }), null); // turned away from the wall
  assert.equal(holeFor(job, newThing(job, 'towel-bar', job.surfaces[0])), null);
});

test('a hole goes along to another wall', () => {
  const job = room(), left = newSurface('left', 'Left', 'wall', 600, 2400), t = newThing(job, 'shower-head', job.surfaces[0]);
  left.place = { x: 0, y: -600, z: 0, turnDeg: 90, tiltDeg: 90 }; job.surfaces.push(left);
  const cut = { ...job, surfaces: cutHole(job, t) }, there = { ...newThing(job, 'shower-head', left), id: t.id }, both = cutHole(cut, there);
  assert.deepEqual(both.map(s => s.openings.length), [0, 0, 1]);
  near(roundOf(both[2].openings[0])!.at[0], 300);
});

test('a sink is set in the counter, in a hole that is smaller than its rim, and is drawn there', () => {
  const job = room(), counter = job.surfaces[1], t = newThing(job, 'sink', counter);
  const next = { ...job, things: [t], surfaces: cutHole(job, t) }, o = next.surfaces[1].openings[0], b = bounds([o.outline]);
  // 30 x 18 in in the middle of 2000 x 600, less 12 mm of rim all round.
  assert.equal(o.type, 'fixture'); [b.x0, b.x1, b.y0, b.y1].forEach((v, i) => near(v, [1000 - 15 * IN + 12, 1000 + 15 * IN - 12, 300 - 9 * IN + 12, 300 + 9 * IN - 12][i]));
  const names = (j: Job) => buildScene(j).scene.children.filter(o => o instanceof Mesh).map(o => o.name);
  assert.ok(!names(next).some(n => n.startsWith('counter/opening-'))); assert.ok(names({ ...next, things: [] }).includes(`counter/opening-${holeId(t)}`));
  assert.deepEqual(next.surfaces[0], job.surfaces[0]);
  // Cabinets under it are open where it hangs: 30 in from 100 mm in, its foot 27 1/8 in up. Beside it, and turned round, they are not.
  const under = { ...newThing(job, 'base-cabinets', job.surfaces[0]), at: { x: 0, y: 0, z: 0 } }, hung = { ...t, at: { x: 100, y: -50, z: 27.125 * IN } }, [s] = sinksIn(under, [under, hung]);
  [s.from, s.to, s.low].forEach((v, i) => near(v, [100, 100 + 30 * IN, 27.125 * IN][i]));
  assert.deepEqual(sinksIn(under, [{ ...hung, at: { ...hung.at, x: 2000 } }]), []); assert.deepEqual(sinksIn({ ...under, turnDeg: 180 }, [hung]), []);
});

test('dragging moves a thing over its wall or over the floor, in whole steps', () => {
  const job = room(), valve = newThing(job, 'shower-valve', job.surfaces[0]), tub = newThing(job, 'tub', job.surfaces[0]);
  assert.deepEqual(dragged(valve, [0, 0, 0], [104, -300, 57], 10), { x: valve.at.x + 100, y: valve.at.y, z: tidyUp(valve.at.z + 60) });
  assert.deepEqual(dragged(tub, [0, 0, 0], [104, -60, 57], 10), { x: tub.at.x + 100, y: tub.at.y, z: tub.at.z }); // near the wall it stays against it
  assert.deepEqual(dragged(tub, [0, 0, 0], [0, -307, 0], 10), { x: tub.at.x, y: tub.at.y - 310, z: tub.at.z });
  // Turned a quarter, along the wall is along y.
  const at = dragged({ ...valve, turnDeg: 90 }, [0, 0, 0], [500, 38, 0], 10); near(at.x, valve.at.x); near(at.y, valve.at.y + 40);
});
const tidyUp = (n: number) => Math.round(n * 1e6) / 1e6;

test('baseboards run along the dry walls that stand on the floor, up to the doors', () => {
  const job = newJob('b', 'B', 'mm'), floor = newSurface('floor', 'Floor', 'floor', 3000, 2000), back = newSurface('back', 'Back', 'wall', 3000, 2400), left = newSurface('left', 'Left', 'wall', 2000, 2400);
  floor.place.y = -2000; left.place = { x: 0, y: -2000, z: 0, turnDeg: 90, tiltDeg: 90 };
  back.openings = [newOpening('door', 'Door', 'door', 1000, 0, 900, 2050), newOpening('window', 'Window', 'window', 2100, 900, 600, 900)];
  const wet = { ...newSurface('wet', 'Wet', 'wall', 900, 2400), wet: true }, over = newSurface('over', 'Over the counter', 'wall', 900, 450); over.place.z = 900;
  job.surfaces = [floor, back, left, wet, over];
  assert.deepEqual(baseboards(job).map(t => [t.name, t.at.x, t.at.y + 0, t.at.z, t.size[0], t.turnDeg]), [['Baseboard, Back', 0, 0, 0, 1000, 0], ['Baseboard, Back', 1900, 0, 0, 1100, 0], ['Baseboard, Left', 0, -2000, 0, 2000, 90]]);
  assert.equal(new Set(baseboards(job).map(t => t.id)).size, 3);
});

test('the shower sample has its fittings on the tile and their holes in it', () => {
  const job = shower(), s = job.surfaces.find(s => s.id === 'shower-left-wall')!;
  for (const id of ['shower-head', 'shower-valve']) {
    const t = job.things.find(t => t.id === id)!, r = roundOf(s.openings.find(o => o.id === holeId(t))!)!;
    assert.equal(holeState(job, t), 'here');
    // The hole with the gap round it lies behind the plate of the fitting.
    const [x] = onSurface(s, toRoom({ ...s, place: { ...t.at, turnDeg: t.turnDeg, tiltDeg: 90 } }, [t.size[0] / 2, 0]));
    near(r.at[0], x);
  }
  // Drilled, not filled: no tile and no grout inside a pipe.
  const { layers } = layoutSurface(job, s.id);
  for (const o of s.openings) for (const l of layers) for (const p of [...l.pieces.map(p => p.shape), ...l.grouted]) assert.ok(!p.outer.some(([x, y]) => Math.hypot(x - roundOf(o)!.at[0], y - roundOf(o)!.at[1]) < roundOf(o)!.d / 2 - 0.05));
  assert.match(packageHtml(job, 'today', sheets(job)), /Holes for pipes \(Shower head, Shower valve\): before drilling/);
});

test('a job of the sixteenth version opens with nothing lost', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v16.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 16); assert.ok(old.things.length > 0);
  assert.deepEqual(readJob(JSON.stringify(old)), { ...addThings(old), things: old.things });
});

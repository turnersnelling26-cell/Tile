// A niche, valve or door put into a wall that is drawn already, sized with its inside following, and taken out again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { narrowPieces } from '../src/core/checks.ts';
import { distances, fillIn, fitIn, hollowOut, readInside, resize, toWhole, usualSize } from '../src/core/fitted.ts';
import { area, bounds, type Box } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { edgeCuts } from '../src/core/place.ts';
import { roundOf } from '../src/core/round.ts';
import { cornerProblems, corners, edgeAt, meetings, outsides, sidesOf } from '../src/core/sides.ts';
import { openSides } from '../src/core/edges.ts';
import { courseProblems } from '../src/core/courses.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';

const sample = (name = 'walk-in-shower'): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const spots = (job: Job, ids: string[]) => ids.map(id => { const s = job.surfaces.find(x => x.id === id)!; return s.outline.map(p => toRoom(s, p).map(n => Math.round(n * 10) / 10).join(' ')).sort(); }).sort();
const hole = (job: Job, wall: string, id: string) => job.surfaces.find(s => s.id === wall)!.openings.find(o => o.id === id)!;

test('a niche put into a wall is the niche the shower builder makes, on every wall', () => {
  for (const wall of ['back', 'left', 'right'] as const) {
    const plain = newShower('in', 2), up = inches(44), across = inches(12), niche = { wall, across, up, width: inches(12), height: inches(24), depth: inches(3.5) };
    const want = { ...newJob('a', 'A', 'in'), surfaces: buildShower({ ...plain, niches: [niche] }).surfaces }, job = { ...newJob('b', 'B', 'in'), surfaces: buildShower(plain).surfaces }, face = job.surfaces.find(s => s.name === `Shower ${wall} wall`)!;
    const made = fitIn(job, face.id, 'niche', [across + inches(6), up - face.place.z + inches(12)]);
    assert.equal(made.inside.length, 5);
    assert.deepEqual(spots(made.job, made.inside), spots(want, want.surfaces.filter(s => s.name.includes('niche')).map(s => s.id)));
    assert.deepEqual(made.job.surfaces.map(s => s.name).sort(), want.surfaces.map(s => s.name).sort());
    assert.ok(made.job.surfaces.filter(s => made.inside.includes(s.id)).every(s => s.wet), 'as wet as its wall');
    assert.equal(meetings(made.job).length, meetings(want).length, 'as closed as that one');
    readJob(writeJob(made.job));
  }
});

test('the tile of the wall runs on into a new niche, with corners decided and sealed as in the rest of the job', () => {
  const start = sample('marble-bathroom'), wall = start.surfaces.find(s => s.name.endsWith('right wall') && !s.openings.length)!, b = bounds([wall.outline]);
  const made = fitIn(start, wall.id, 'niche', [(b.x0 + b.x1) / 2, inches(52)], { width: inches(12), height: inches(12) }), { job } = made;
  for (const id of made.inside) {
    const s = job.surfaces.find(x => x.id === id)!, laid = layoutSurface(job, id);
    assert.ok(laid.layers[0].pieces.length, s.name); assert.equal(laid.layers[0].layer.mortar, start.layers.find(l => l.surface === wall.id)!.mortar);
    assert.deepEqual(cornerProblems(job, s), []); assert.deepEqual(courseProblems(job, s), []);
    if (start.surfaces.some(x => x.edges.some(e => e.sealant))) assert.deepEqual(openSides(job, s).map(x => x.name), []);
  }
  const front = outsides(job).filter(c => c.one.surface.id === wall.id && c.one.opening?.id === made.opening); assert.equal(front.length, 4);
  // Nothing else of the job is touched.
  for (const s of start.surfaces) if (s !== wall) assert.deepEqual(job.surfaces.find(x => x.id === s.id), s);
  assert.deepEqual(job.layers.slice(0, start.layers.length), start.layers);
  assert.ok(corners(job).length > corners(start).length);
});

test('another size: the inside follows, the tile in it stays where it was, and going back gives the same job', () => {
  const start = sample(), wall = start.surfaces.find(s => s.openings.some(o => o.type === 'niche'))!, o = wall.openings.find(x => x.type === 'niche')!, was = bounds([o.outline]);
  const is = readInside(start, wall, o); assert.ok(is && is !== 'other'); assert.equal(is.ids.size, 5);
  const to: Box = { x0: was.x0 - 30, y0: was.y0 - 20, x1: was.x1 + 12, y1: was.y1 + 40 }, { job, loose } = resize(start, wall.id, o.id, to, is.depth - 10); assert.equal(loose, false);
  const now = readInside(job, job.surfaces.find(s => s.id === wall.id)!, hole(job, wall.id, o.id)); assert.ok(now && now !== 'other'); assert.equal(now.depth, is.depth - 10);
  assert.equal(meetings(job).length, meetings(start).length, 'it is as closed as before');
  // A joint of the back is at the same place in the room.
  const back = is.ids.get('back')!, at = (j: Job) => { const s = j.surfaces.find(x => x.id === back)!, l = j.layers.find((x): x is FieldLayer => x.surface === back && x.type === 'field'); const p = l ? toRoom(s, l.origin) : null; return p && [p[0], p[2]].map(n => Math.round(n * 100) / 100); };
  assert.deepEqual(at(job), at(start));
  const again = resize(job, wall.id, o.id, was, is.depth).job;
  assert.deepEqual(spots(again, [...is.ids.values()]), spots(start, [...is.ids.values()]));
  assert.throws(() => resize(start, wall.id, o.id, { ...to, x0: -5 }), /past the edge/);
  // An inside corrected by hand is left alone, and that is said.
  const bent = { ...start, surfaces: start.surfaces.map(s => s.id === back ? { ...s, outline: s.outline.map(([x, y], i): [number, number] => i === 2 ? [x + 8, y] : [x, y]) } : s) };
  const kept = resize(bent, wall.id, o.id, to); assert.equal(kept.loose, true); assert.equal(kept.job.surfaces.find(s => s.id === back), bent.surfaces.find(s => s.id === back));
});

test('a size that ends at the joints, worked out by hand', () => {
  const job = newJob('j', 'J', 'mm');
  job.materials.push({ ...newMaterial('tile'), id: 't', name: 'T', size: [198, 98] });
  job.surfaces = [{ ...newSurface('w', 'Wall', 'wall', 1200, 700), openings: [newOpening('n', 'Niche', 'niche', 300, 200, 350, 260)] }];
  const l: FieldLayer = { ...newField('f', 'Field', 'w', 't'), pattern: { type: 'grid' }, joint: 2, edgeJoint: 5, origin: [105, 5] }; job.layers = [l];
  // The tile stops 5 before the hole, at 295 and 655 across and at 195 and 465 up. Tiles end at 103, 303, 503 and begin at 505, 705; rows end at 203 and begin at 405, 505.
  // Across, 8 and 50 to the right would make it 392 wide, more than the 368.3 between studs, so the right side goes 150 to the left. Up, 8 and 40.
  assert.deepEqual(toWhole(job, l, 'n'), { box: { x0: 308, x1: 500, y0: 208, y1: 500 }, across: true, up: true, turns: false });
  const next = resize(job, 'w', 'n', toWhole(job, l, 'n')!.box).job, laid = layoutSurface(next, 'w').layers[0];
  const round = edgeCuts(next, l, laid.room, laid.pieces).filter(c => c.opening); assert.equal(round.length, 4); assert.ok(round.every(c => c.full), 'whole tile on every side');
  assert.deepEqual(toWhole(next, l, 'n')!.box, { x0: 308, x1: 500, y0: 208, y1: 500 }, 'and then it stays');
  assert.equal(toWhole(job, { ...l, rotationDeg: 45 }, 'n'), null);
});

test('in a real job a new niche comes out with no cut round it that is narrow', () => {
  const start = sample('hill-country-shower'), wall = start.surfaces.find(s => s.type === 'wall' && !s.openings.length && start.layers.some(l => l.surface === s.id && l.type === 'field') && bounds([s.outline]).x1 > 700);
  if (!wall) return assert.fail('the sample has no bare wall any more; choose another');
  const b = bounds([wall.outline]), made = fitIn(start, wall.id, 'niche', [(b.x0 + b.x1) / 2, inches(48)]), l = made.job.layers.find((x): x is FieldLayer => x.surface === wall.id && x.type === 'field')!, fit = toWhole(made.job, l, made.opening);
  assert.ok(fit);
  const { job } = resize(made.job, wall.id, made.opening, fit.box), count = (j: Job) => narrowPieces(j, layoutSurface(j, wall.id)).length;
  assert.ok(count(job) <= count(start), 'no more than without the niche');
});

test('a valve is a round hole, a door reaches the floor, and what does not fit says why', () => {
  const job = { ...newJob('j', 'J', 'in'), surfaces: [newSurface('w', 'Wall', 'wall', inches(60), inches(84))] };
  const valve = fitIn(job, 'w', 'valve', [inches(30), inches(44)]); assert.deepEqual(roundOf(hole(valve.job, 'w', valve.opening)), { at: [inches(30), inches(44)], d: inches(4) });
  const door = fitIn(valve.job, 'w', 'door', [inches(44), inches(20)], { width: inches(20), height: inches(40) }); assert.equal(bounds([hole(door.job, 'w', door.opening).outline]).y0, 0);
  assert.throws(() => fitIn(valve.job, 'w', 'niche', [inches(30), inches(44)]), /overlap Valve/); assert.throws(() => fitIn(job, 'w', 'niche', [inches(3), inches(44)]), /past the edge of Wall/);
  assert.equal(usualSize('niche', 'mm').depth, 90);
  // Without tile the inside is bare, and a wide niche says what it does to the framing.
  const wide = fitIn(job, 'w', 'niche', [inches(30), inches(44)], { width: inches(24) }); assert.equal(wide.job.layers.length, 0); assert.match(wide.notes.join(' '), /wider than the 14 1\/2 in between studs 16 in apart/);
  // A second one gets a name of its own.
  const two = fitIn(wide.job, 'w', 'niche', [inches(30), inches(70)], { height: inches(12) }); assert.equal(hole(two.job, 'w', two.opening).name, 'Niche 2'); assert.equal(new Set(two.job.surfaces.map(s => s.name)).size, 11);
  const floor = { ...job, surfaces: [newSurface('f', 'Floor', 'floor', 2000, 2000)] }; assert.match(fitIn(floor, 'f', 'niche', [1000, 1000]).notes.join(), /only the hole is drawn/);
});

test('taking a niche out leaves the wall as it was before', () => {
  const start = sample('marble-bathroom'), wall = start.surfaces.find(s => s.name.endsWith('right wall') && !s.openings.length)!, made = fitIn(start, wall.id, 'niche', [bounds([wall.outline]).x1 / 2, inches(52)], { height: inches(12) }), back = fillIn(made.job, wall.id, made.opening);
  assert.deepEqual(back.surfaces, start.surfaces); assert.deepEqual(back.layers, start.layers);
  // A hole that was only drawn gets its inside later.
  const flat = { ...start, surfaces: start.surfaces.map(s => s === wall ? { ...s, openings: [...s.openings, newOpening('n', 'Shelf', 'niche', 300, 1200, 300, 300)] } : s) }, deep = hollowOut(flat, wall.id, 'n', 90); assert.equal(deep.inside.length, 5);
});

test('distances run to the edge of the wall, also where that is not straight', () => {
  const wall = { ...newSurface('w', 'Wall', 'wall', 1, 1), outline: [[0, 0], [1000, 0], [1000, 400], [600, 400], [600, 2000], [0, 2000]] as [number, number][] };
  const d = Object.fromEntries(distances(wall, { x0: 200, y0: 900, x1: 500, y1: 1100 }).map(x => [x.end, x.length])); assert.deepEqual(d, { left: 200, right: 100, bottom: 900, top: 900 });
  assert.ok(area([{ outer: wall.outline, holes: [] }]) > 0 && sidesOf(wall).length === 6 && edgeAt(sidesOf(wall)[0]).laps === null);
});

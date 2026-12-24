// Outside corners: which tile laps over the edge of the next, worked out by hand and checked as solids in the room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds, rect } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { cornerProblems, decideCorners, edgeAt, outsides, setLap, sidesOf, trimsOf } from '../src/core/sides.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml } from '../src/install/package.ts';
import { surfaceCuts } from '../src/make/cutlist.ts';
import { check } from './corners.ts';
import { buildScene } from '../src/view/scene.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { entryway } from '../samples/entryway.ts';
import { mural } from '../samples/mural-wall.ts';
import { shower } from '../samples/walk-in-shower.ts';

const near = (a: number, b: number, what = '') => assert.ok(Math.abs(a - b) < 0.01, `${what} ${a} is not ${b}`);
/** A wall with an opening 400 x 300 whose sill is a surface 100 deep. Wall tile is 8 on a bed of 4, sill tile 10 on a bed of 3. Joints and edge gaps are 2. */
function sill(): Job {
  const job = newJob('n', 'N', 'mm'), wall = newSurface('wall', 'Wall', 'wall', 1000, 1000), low = newSurface('sill', 'Sill', 'other', 400, 100);
  wall.openings = [newOpening('niche', 'Niche', 'niche', 300, 400, 400, 300)];
  low.place = { x: 300, y: 0, z: 400, turnDeg: 0, tiltDeg: 0 };
  job.surfaces = [wall, low];
  const [a, b] = job.materials;
  Object.assign(a, { size: [100, 100], thickness: 8 }); Object.assign(b, { size: [400, 200], thickness: 10 });
  job.layers = [{ ...newField('w', 'Wall tile', 'wall', a.id), pattern: { type: 'grid' }, joint: 2, edgeJoint: 2, bed: 4 }, { ...newField('s', 'Sill tile', 'sill', b.id), pattern: { type: 'grid' }, joint: 2, edgeJoint: 2, bed: 3, origin: [0, -50] }];
  return job;
}
const box = (job: Job, id: string) => bounds(layoutSurface(job, id).layers[0].pieces.map(p => p.shape.outer));
const side = (job: Job, id: string, name: string) => sidesOf(job.surfaces.find(s => s.id === id)!).find(x => x.name === name)!;
/** The highest wall tile under the opening. */
const under = (job: Job) => Math.max(...layoutSurface(job, 'wall').layers[0].pieces.map(p => bounds([p.shape.outer])).filter(b => b.x0 > 310 && b.x1 < 690 && b.y1 < 550).map(b => b.y1));

test('a hand-worked niche edge gives the right cut widths', () => {
  const job = sill();
  // Not decided: both stop 2 short of the bare edge, and it is reported on both.
  near(box(job, 'sill').y0, 2); near(under(job), 398);
  assert.match(cornerProblems(job, job.surfaces[0]).join(), /^Neither tile covers the edge of the other at: Niche, bottom \(Sill\)\. Choose which one laps over/);
  assert.match(cornerProblems(job, job.surfaces[1]).join(), /side 1 to 2 \(Wall\)/);

  // The sill laps over: it runs past the wall by 4 + 8 = 12, flush with the wall tile. The back edge is still 98, so the cut is 110 deep.
  // The wall tile goes up behind it to 3 (the back of the sill tile) less the gap of 2: 401.
  const over = { ...job, surfaces: decideCorners(job) };
  assert.deepEqual([edgeAt(side(over, 'sill', 'Side 1 to 2')).laps, edgeAt(side(over, 'wall', 'Niche, bottom')).laps], [0, null], 'the one that faces up goes over');
  near(box(over, 'sill').y0, -12); near(box(over, 'sill').y1, 98); near(under(over), 401);
  assert.deepEqual(surfaceCuts(over, over.surfaces[1], layoutSurface(over, 'sill')).cuts.map(c => c.size.map(v => +v.toFixed(3))), [[396, 110]]);
  assert.deepEqual(over.surfaces.flatMap(s => cornerProblems(over, s)), []);
  assert.deepEqual(readJob(writeJob(over)), over);

  // A trim that shows 3 at its end: the tile stops 2 (the gap) before it, at 12 - 3 - 2 = 7.
  const trimmed = { ...job, surfaces: setLap(job, side(job, 'sill', 'Side 1 to 2'), 'over', 3) };
  near(box(trimmed, 'sill').y0, -7); near(under(trimmed), 401);
  const [trim] = trimsOf(trimmed, trimmed.surfaces[1]), t = bounds([trim.shapes[0].outer]);
  near(t.y0, -12); near(t.y1, -9);

  // The other way round: the wall tile runs up to 400 + 3 + 10 = 413, and the sill stops 2 short of its back, at -4 + 2 = -2.
  const wall = { ...over, surfaces: setLap(over, side(over, 'sill', 'Side 1 to 2'), 'under') };
  near(under(wall), 413); near(box(wall, 'sill').y0, -2);
  assert.deepEqual([edgeAt(side(wall, 'sill', 'Side 1 to 2')).laps, edgeAt(side(wall, 'wall', 'Niche, bottom')).laps], [null, 0]);
  assert.match(packageHtml(wall, 'today'), /tile laps over the next surface’s: its end is flush with that face and shows/);
  assert.match(packageHtml(wall, 'today'), /tile stops behind the next surface’s/);

  const both = { ...over, surfaces: over.surfaces.map(s => s.id === 'wall' ? { ...s, edges: [{ ...edgeAt(side(over, 'wall', 'Niche, bottom')), laps: 0 }] } : s) };
  assert.match(cornerProblems(both, both.surfaces[0]).join(), /Each tile is set to lap over the other/);
  near(box(both, 'sill').y0, 2);
});

test('only the tile that lies at the edge runs on, and a corner far from square is left alone', () => {
  const job = sill(), field = job.layers[1] as FieldLayer;
  job.surfaces = decideCorners(job);
  // The front layer covers the left half of the sill. Both run on, each on its own part.
  job.layers.push({ ...field, id: 'front', name: 'Front', region: rect(0, 0, 200, 100) });
  const boxes = layoutSurface(job, 'sill').layers.map(l => bounds(l.pieces.map(p => p.shape.outer)));
  near(boxes[0].y0, -12); near(boxes[1].y0, -12); near(boxes[1].x1, 198); near(boxes[0].x0, 200, 'the back one starts a joint from the front one');
  // An area that stays away from the edge does not reach it.
  (job.layers[2] as FieldLayer).region = rect(100, 40, 50, 30);
  near(bounds(layoutSurface(job, 'sill').layers[1].pieces.map(p => p.shape.outer)).y0, 42);

  const steep = sill(); steep.surfaces[1].place.tiltDeg = 30;
  assert.match(cornerProblems(steep, steep.surfaces[1]).join(), /^Far from square, so cuts go to the bare edge at: side 1 to 2/);
  steep.surfaces = decideCorners(steep);
  assert.ok(steep.surfaces.every(s => !s.edges.length));
  near(box(steep, 'sill').y0, 2);
});

test('in showers, every outside corner is filled once, whichever tile goes over', () => {
  assert.equal(check(shower(), 'sample'), 7);
  for (const along of ['left', 'right', 'back'] as const) for (const inner of [false, true]) for (const flip of [false, true]) {
    const job = newJob('s', 'S', 'in'), { surfaces, problems } = buildShower({ ...newShower('in', 2), drain: { type: 'linear', along: 'back', length: inches(40), width: inches(2.5) }, bench: { along, depth: inches(14), height: inches(18) }, niches: [{ wall: along === 'back' ? 'left' : 'back', across: inches(18), up: inches(44), width: inches(12), height: inches(14), depth: inches(3.5) }] });
    assert.deepEqual(problems, []);
    // In the order of the list, or the other way round, which also turns round every inside corner.
    job.surfaces = inner ? [...surfaces].reverse() : surfaces;
    job.layers = job.surfaces.map(s => newField(`${s.id}-tile`, 'Tile', s.id));
    job.surfaces = decideCorners(job);
    if (flip) for (const c of outsides(job)) if (edgeAt({ ...c.one, surface: job.surfaces.find(s => s.id === c.one.surface.id)! }).laps === 0) job.surfaces = setLap(job, outsides(job).find(k => k.one.surface.id === c.one.surface.id && k.one.name === c.one.name)!.one, 'under', 3);
    assert.ok(check(job, `bench ${along}${inner ? ', reversed' : ''}${flip ? ', flipped with trim' : ''}`) > 6);
  }
});

test('the samples have every corner decided, and 3D shows the trim', () => {
  for (const make of [entryway, backsplash, mural, shower]) { const job = make(); assert.deepEqual(job.surfaces.flatMap(s => cornerProblems(job, s)), []); }
  const { scene } = buildScene(shower());
  assert.ok(scene.getObjectByName('shower-back-wall/trim-niche-1'));
});

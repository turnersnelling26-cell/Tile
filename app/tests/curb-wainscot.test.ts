// A shower at the end of a room whose other walls are tiled to wainscot height: the curb is drawn as it is bought, and the room is ended at its new outer face.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { bases } from '../src/core/base.ts';
import { readJob, writeJob, type Job, type Surface } from '../src/core/job.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { meetings } from '../src/core/sides.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { curbFit, drawCurb } from '../src/install/curb.ts';
import { pairOf } from '../src/install/refit.ts';
import { catalog } from '../server/catalog.ts';

const c = catalog(), near = (a: number, b: number, what = '') => assert.ok(Math.abs(a / 25.4 - b) < 0.02, `${what} ${a / 25.4}, not ${b}`);
const at = (j: Job, id: string): Surface => j.surfaces.find(s => s.id === id)!, span = (s: Surface, i: 0 | 1 | 2) => { const v = s.outline.map(p => toRoom(s, p)[i]); return [Math.min(...v), Math.max(...v)]; };
const pairs = (j: Job) => meetings(j).map(pairOf).sort();
/** 60 x 36 in with a curb, and a room 60 in deep in front of it. `from`: how far from the back wall of the shower the walls of the room begin; the curb ends there. */
function bath(curb: number, more: Partial<Shower> = {}, from = 36 + curb, turnDeg = 0): Job {
  const { surfaces, problems } = buildShower({ ...newShower('in', 2), width: inches(60), depth: inches(36), height: inches(84), curb: { width: inches(curb), height: inches(4) }, ...more } as Shower); assert.deepEqual(problems, []);
  const end = 36 + curb + 60, place = (x: number, y: number, turnDeg: number, tiltDeg: number) => ({ x: inches(x), y: -inches(y), z: 0, turnDeg, tiltDeg });
  const room: Surface[] = [{ ...newSurface('room', 'Room floor', 'floor', inches(60), inches(60)), place: place(0, end, 0, 0) },
    { ...newSurface('left', 'Bath left wall', 'wall', inches(end - from), inches(42)), place: place(0, end, 90, 90) }, { ...newSurface('right', 'Bath right wall', 'wall', inches(end - from), inches(42)), place: place(60, from, -90, 90) }, { ...newSurface('front', 'Bath front wall', 'wall', inches(60), inches(42)), place: place(60, end, 180, 90) }];
  const start = newJob('bath', 'Bath', 'in'), tile = start.materials.find(m => m.type === 'tile')!.id, grout = start.materials.find(m => m.type === 'grout')!.id, a = turnDeg * Math.PI / 180;
  const all = [...surfaces, ...room].map(s => ({ ...s, place: { ...s.place, x: s.place.x * Math.cos(a) - s.place.y * Math.sin(a), y: s.place.x * Math.sin(a) + s.place.y * Math.cos(a), turnDeg: s.place.turnDeg + turnDeg } }));
  const job: Job = { ...start, surfaces: all, layers: all.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(`l${i}`, 'Field tile', s.id, tile, grout)) };
  return assemble(job, c, { ...startBuild(job), system: 'schluter', walls: 'studs', floor: 'wood', pan: 'mortar' }).job;
}

test('the walls of the room are ended at the new face of the curb, narrower or wider, and stay on their floor', () => {
  for (const curb of [5, 4]) for (const turnDeg of [0, 90]) {
    const job = bath(curb, {}, undefined, turnDeg), fit = curbFit(job)!; assert.equal(fit.hindered, ''); near(fit.wide[1], 4.5); assert.ok(fit.lift > 10, 'the shower goes up');
    const { job: next, notes } = drawCurb(job); assert.deepEqual(notes, []); assert.deepEqual(pairs(next), pairs(job), 'everything that touched still does'); assert.deepEqual(readJob(writeJob(next)), next);
    const i = turnDeg ? 0 : 1, long = (s: Surface) => { const [a, b] = span(s, i); return b - a; };
    for (const id of ['room', 'left', 'right']) near(long(at(next, id)), 60 + curb - 4.5, id);
    for (const id of ['left', 'right', 'front']) { near(span(at(next, id), 2)[0], 0, id); near(span(at(next, id), 2)[1], 42, id); }
    assert.deepEqual(at(next, 'front'), at(job, 'front')); near(bases(next)[0].curb!.wide, 4.5); assert.equal(curbFit(next)!.done, true); assert.equal(drawCurb(next).job, next);
  }
});

test('a wall that runs through both is still refused, with the reason', () => {
  for (const drain of [undefined, { type: 'point', fromLeft: inches(30), fromBack: inches(18), size: inches(4) } as const]) {
    const job = bath(5, drain && { drain }, 0), whole: Job = { ...job, surfaces: job.surfaces.filter(s => !/(?<!Bath) (left|right) wall$/.test(s.name) || s.name.startsWith('Bath')) };
    const left = whole.surfaces.filter(s => s.name.endsWith('left wall')); assert.equal(left.length, 1);
    assert.match(curbFit(whole)!.hindered, /Bath left wall.* on the floor of the shower and on that of the room\. Divide it/); assert.throws(() => drawCurb(whole), /Divide it where the curb ends first/);
  }
});

test('a wainscot that only comes near the curb stays as it is', () => {
  const job = bath(5, {}, 36 + 5 + 3), next = drawCurb(job).job; for (const id of ['left', 'right', 'front']) assert.deepEqual(at(next, id), at(job, id)); assert.equal(curbFit(next)!.done, true);
});

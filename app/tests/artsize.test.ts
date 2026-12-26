// Stone art drawn to the size of a wall or a shower floor, after that size changed: it is reported, and drawn again in the same way and stones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { misfits, misfitWords, refitted } from '../src/core/artSize.ts';
import { fillOf, madeArt, placeArt } from '../src/core/artShelf.ts';
import { drainFloor, floorArt } from '../src/core/floorArt.ts';
import { rect } from '../src/core/geometry.ts';
import { readJob, writeJob, type InlayLayer, type Job } from '../src/core/job.ts';
import { mended, mends } from '../src/core/mend.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { restone } from '../src/core/restone.ts';
import { CENTER_ART, centerFloor, layCenter } from '../src/core/centerArt.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { inches as n } from '../src/core/units.ts';

const wall = (w: number, h: number): Job => { const job = newJob('j', 'J', 'in'); return { ...job, surfaces: [newSurface('wall', 'Feature wall', 'wall', n(w), n(h))] }; };
const showerSurfaces = (drain: 'line' | 'middle', w: number, d: number): Job => { const j = newJob('s', 'S', 'in'), base = newShower('in', 2); return { ...j, surfaces: buildShower({ ...base, width: n(w), depth: n(d), drain: drain === 'line' ? { type: 'linear', along: 'back', length: n(w), width: n(2.5) } : { type: 'point', fromLeft: n(w / 2), fromBack: n(d / 2), size: n(4) } }).surfaces }; };
const resize = (job: Job, id: string, w: number, h: number): Job => ({ ...job, surfaces: job.surfaces.map(s => s.id === id ? { ...s, outline: rect(0, 0, n(w), n(h)) } : s) });
const art = (job: Job, i = 0) => job.layers[i] as InlayLayer, rectOf = (l: InlayLayer) => 'rect' in l.design.canvas ? l.design.canvas.rect : [];
const covered = (job: Job, id: string, way = 1) => { const s = job.surfaces[0]; return placeArt(job, madeArt(id, ...fillOf(s), way), { surface: s.id, as: 'inlay' }).job; };

test('a wall that measures a little less than its drawing gets the same drawing for the new size', () => {
  const was = covered(wall(60, 60), 'eight-star-lattice'); assert.deepEqual(misfits(was), []); assert.deepEqual(mends(was), []);
  const now = resize(was, 'wall', 59.25, 60.5), [m] = misfits(now); assert.deepEqual(m.to, [59, 60.25]); assert.deepEqual(m.from, [59.75, 59.75]);
  assert.match(misfitWords(now, now.surfaces[0])[0], /drawn for 59 3\/4 in x 59 3\/4 in, and there is room for 59 in x 60 1\/4 in now/);
  assert.deepEqual(mends(now).map(x => x.kind), ['art']); const { job, notes } = mended(now, ['art']); assert.match(notes[0], /drawn again for 59 in x 60 1\/4 in/);
  assert.deepEqual(rectOf(art(job)), [59, 60.25]); assert.deepEqual(art(job).center, [n(59.25) / 2, n(60.5) / 2]); assert.equal(art(job).id, art(was).id); assert.equal(art(job).joint, art(was).joint); assert.deepEqual(misfits(job), []); readJob(writeJob(job));
});
test('the way it was drawn in and the stones it was given stay', () => {
  const plain = covered(wall(48, 48), 'garden-rose', 3), ground = Object.values(art(plain).design.stones)[0], was = restone(plain, art(plain).id, { [ground]: 'nero' }).job, job = refitted(resize(was, 'wall', 50, 48)).job, l = art(job);
  assert.deepEqual(l.design.parts, madeArt('garden-rose', 49.75, 47.75, 3).parts); assert.equal(l.design.request, 'Way 3');
  assert.ok(Object.values(l.design.stones).includes('nero')); assert.ok(!Object.values(l.design.stones).includes(ground)); for (const s of l.stones) assert.ok(job.materials.some(m => m.id === s.material), s.code);
  assert.deepEqual(new Set(l.stones.map(s => s.code)), new Set(Object.keys(l.design.stones))); readJob(writeJob(job));
});
test('a panel that was meant to be smaller, turned or put to one side is left alone', () => {
  const job = wall(96, 60), put = (more: object) => placeArt(job, madeArt('eight-star-lattice', 48, 59.75), { surface: 'wall', as: 'inlay', ...more }).job;
  assert.deepEqual(misfits(put({})), []); assert.deepEqual(misfits(put({ turned: 90 })), []);
  assert.deepEqual(misfits(placeArt(job, madeArt('eight-star-lattice', 90, 59.75), { surface: 'wall', as: 'inlay', center: [n(46), n(30)] }).job).length, 1, 'close to the whole wall');
  assert.deepEqual(misfits(placeArt(job, madeArt('eight-star-lattice', 58, 36), { surface: 'wall', as: 'inlay' }).job), []);
});
test('the stone floor of a shower follows its pan, for a drain along one side and for one in the middle', () => {
  const line = showerSurfaces('line', 60, 36), floor = line.surfaces.find(s => drainFloor(line, s))!, pan = drainFloor(line, floor)!, laid = placeArt({ ...line, layers: [] }, floorArt(pan.size)[0], { surface: floor.id, as: 'inlay' }).job; assert.deepEqual(misfits(laid), []);
  const deeper = showerSurfaces('line', 60, 48), now = { ...laid, surfaces: deeper.surfaces }; assert.equal(misfits(now).length, 1, 'any difference counts on a floor'); const { job } = refitted(now); assert.deepEqual(misfits(job), []); assert.ok(rectOf(art(job))[1] > rectOf(art(laid))[1] + 11);
  const mid = showerSurfaces('middle', 48, 48), faces = centerFloor(mid, mid.surfaces.find(s => centerFloor(mid, s))!)!, round = layCenter({ ...mid, layers: [] }, CENTER_ART[0], faces, 'grout-grey').job; assert.equal(round.layers.length, 4); assert.deepEqual(misfits(round), []);
  const wider = { ...round, surfaces: showerSurfaces('middle', 54, 48).surfaces }; assert.ok(misfits(wider).length >= 2); const done = refitted(wider); assert.equal(done.notes.length, 1); assert.deepEqual(misfits(done.job), []); assert.deepEqual(done.job.layers.map(l => l.id), round.layers.map(l => l.id)); readJob(writeJob(done.job));
});
test('no sample is said to misfit', () => {
  const dir = new URL('../samples/', import.meta.url); for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) assert.deepEqual(misfits(readJob(readFileSync(new URL(f, dir), 'utf8'))).map(m => m.layer.name), [], f);
});

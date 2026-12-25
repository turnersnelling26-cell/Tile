// Outlets are cut to the box in the wall, so that the cover plate hides the cut.
import test from 'node:test';
import assert from 'node:assert/strict';
import { plateOver, plateSized } from '../src/core/boxes.ts';
import { usualSize } from '../src/core/fitted.ts';
import { bounds } from '../src/core/geometry.ts';
import type { Job } from '../src/core/job.ts';
import { mended, mends } from '../src/core/mend.ts';
import { newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml } from '../src/install/package.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';

const wall = (w: number, h: number, units: Job['units'] = 'in'): Job => { const job = newJob('box', 'Box', units), s = newSurface('w', 'Wall', 'wall', 2000, 1000); return { ...job, surfaces: [{ ...s, openings: [newOpening('o', 'Outlet', 'outlet', 500, 300, w, h)] }] }; };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.02, `${a} is not ${b}`);

test('a new outlet is the box, and a standard plate covers it with its joint', () => {
  const { width, height } = usualSize('outlet', 'in'); near(width, inches(2.25)); near(height, inches(3.75));
  const p = plateOver(wall(width, height).surfaces[0].openings[0]); near(p.x1 - p.x0, inches(2.75)); near(p.y1 - p.y0, inches(4.5));
  assert.ok(width + 2 * inches(1 / 8) < p.x1 - p.x0 && height + 2 * inches(1 / 8) < p.y1 - p.y0, 'with 1/8 in beside the box the cut still lies under the plate');
  assert.deepEqual(mends(wall(width, height)), []);
});

test('an outlet drawn as its cover plate is told, and put right on the same middle', () => {
  for (const [w, h, units, to] of [[inches(2.75), inches(4.5), 'in', [2.25, 3.75]], [inches(4.5625), inches(4.5), 'in', [4.0625, 3.75]], [inches(4.5), inches(2.75), 'in', [3.75, 2.25]], [70, 115, 'mm', [57.3 / 25.4, 95.95 / 25.4]]] as const) {
    const job = wall(w, h, units), was = bounds([job.surfaces[0].openings[0].outline]), found = mends(job);
    assert.deepEqual(found.map(m => m.kind), ['outlets']); assert.match(found[0].why, /Outlet on Wall: drawn as large as the cover plate/);
    const { job: done, notes } = mended(job, ['outlets']), now = bounds([done.surfaces[0].openings[0].outline]);
    near(now.x1 - now.x0, inches(to[0])); near(now.y1 - now.y0, inches(to[1])); near(now.x0 + now.x1, was.x0 + was.x1); near(now.y0 + now.y1, was.y0 + was.y1);
    assert.deepEqual(mends(done), []); assert.match(notes.join(' '), /Measure the real box/);
  }
  assert.deepEqual(plateSized(wall(inches(3), inches(6))), [], 'any other size is what somebody measured');
});

test('the setter reads how to cut round a box', () => {
  const html = packageHtml(backsplash(), 'today');
  assert.match(html, /drawn as the box in the wall, without its cover plate\. Measure the real box before cutting\. Leave no more than 1\/8 in beside it/); assert.match(html, /more than 1\/4 in behind the face of the tile, it needs a box extender/);
});

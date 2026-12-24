// The four sample jobs of the goal, each taken from its surfaces to the job package and the client's price.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml, sheets } from '../src/install/package.ts';
import { cutPlan } from '../src/make/nest.ts';
import { priceOf } from '../src/core/price.ts';
import { presentationHtml } from '../src/share/presentation.ts';
import { buildScene } from '../src/view/scene.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { entryway } from '../samples/entryway.ts';
import { mural } from '../samples/mural-wall.ts';
import { shower } from '../samples/walk-in-shower.ts';

for (const [file, make] of [['walk-in-shower', shower], ['kitchen-backsplash', backsplash], ['entryway', entryway], ['mural-wall', mural]] as [string, () => Job][]) test(`${file}: every step gives its output`, () => {
  const job = make(), tiled = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id));
  assert.equal(readFileSync(new URL(`../samples/${file}.json`, import.meta.url), 'utf8'), writeJob(job), `run: node samples/${file}.ts`);
  assert.deepEqual(readJob(writeJob(job)), job);
  // Seen: all of it is there, with something in the room or a light to see it by, and views for the pictures.
  const { scene, failed } = buildScene(job);
  assert.deepEqual(failed, []);
  for (const t of job.things) assert.ok(scene.children.some(o => o.name.startsWith(`thing:${t.id}/`)), t.name);
  for (const l of job.layers) assert.ok(scene.children.some(o => o.name.startsWith(`${l.surface}/${l.id}/tile`)), l.name);
  assert.ok(job.views.length > 0 && job.lighting.lamps.length > 0);
  // Bought: everything has a cost, so the total leaves nothing out.
  const { items, total, unpriced } = jobTakeoff(job);
  assert.deepEqual([unpriced, items.filter(i => i.cost === null).map(i => i.material.name)], [0, []]);
  assert.ok(Math.abs(items.reduce((t, i) => t + i.cost!, 0) - total) < 0.005);
  for (const l of job.layers) assert.ok(items.some(i => i.material.id === l.mortar) && items.some(i => i.material.id === l.grout), l.name);
  assert.deepEqual(priceOf(job).missing, []);
  // Made and installed: a sheet for every tiled surface, and a map for every inlay.
  const list = sheets(job), html = packageHtml(job, 'today', list), offer = presentationHtml(job, 'today', list);
  assert.deepEqual(list.map(s => s.surface.id), tiled.map(s => s.id));
  for (const s of tiled) assert.ok(html.includes(s.name) && offer.includes(s.name), s.name);
  assert.equal(cutPlan(job).maps.length, job.layers.filter(l => l.type === 'inlay' || (l.type === 'border' && l.fill.type === 'inlay')).length);
  for (const { problems } of list) assert.deepEqual(problems.filter(p => /movement joint|corner|do not meet|cannot be|nowhere/i.test(p)), []);
});

test('the octagons and dark squares of the entryway are counted right, checked by looking at points', () => {
  const job = entryway(), field = job.layers[0], IN = inches(1);
  assert.ok(field.type === 'field' && field.pattern.type === 'octagon-dot');
  // Where this tile goes, in inches: 1/8 in off the walls of the L, 1/8 in clear of the border (6 to 12 in from the walls) and of the medallion (15 in round 54, 54).
  const inL = (x: number, y: number, d: number) => x > d && y > d && y < 126 - d && x < 144 - d && (x < 102 - d || y < 84 - d);
  const goes = (x: number, y: number) => inL(x, y, 0.125) && (!inL(x, y, 5.875) || inL(x, y, 12.125)) && Math.hypot(x - 54, y - 54) > 15.125;
  // Tiles 12 in wide, 1/8 in apart. A 3 in square on its corner reaches 2.1213 in; its middle is half a joint off the corner of a tile. What is clipped off
  // an octagon keeps 1/8 in between the two: |x| + |y| from that middle is at least 2.1213 + 0.125 x 1.41421.
  const [ox, oy] = field.origin.map(v => v / IN), pitch = 12.125, dot = 3 / Math.SQRT2, off = dot + 0.125 * Math.SQRT2, steps = [...Array(241).keys()].map(i => i / 240);
  let octagons = 0, squares = 0;
  for (let r = -7; r < 7; r++) for (let c = -8; c < 8; c++) {
    const x = ox + c * pitch, y = oy + r * pitch, cx = x - 0.0625, cy = y - 0.0625, near = (u: number, v: number) => Math.min(...[0, 1].flatMap(i => [0, 1].map(j => Math.abs(u - cx - i * pitch) + Math.abs(v - cy - j * pitch))));
    if (steps.some(a => steps.some(b => near(x + 12 * a, y + 12 * b) >= off && goes(x + 12 * a, y + 12 * b)))) octagons++;
    if (steps.some(a => steps.some(b => { const u = (2 * a - 1) * dot, v = (2 * b - 1) * dot; return Math.abs(u) + Math.abs(v) <= dot && goes(cx + u, cy + v); }))) squares++;
  }
  const { items } = jobTakeoff(job), of = (id: string) => items.find(i => i.material.id === id)!;
  // With 10% waste: 131 x 1.1 = 144.1, so 145 and 15 boxes that say they cover 10 sq ft: 150 x $9.50. 119 x 1.1 = 130.9, so 131 and 5 boxes of 32: 160 x $1.40.
  assert.deepEqual([octagons, squares], [131, 119]);
  assert.deepEqual([of('limestone-12x12'), of('dark-marble-3x3')].map(i => [i.used, i.need, i.packs, +i.cost!.toFixed(2)]), [[131, 145, 15, 1425], [119, 131, 5, 224]]);
});

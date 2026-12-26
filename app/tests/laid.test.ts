// What is remembered so that no page counts the same twice: how a surface was laid out, and how pieces were arranged on their stone. None of it may ever be out of date.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layAnew, layoutSurface } from '../src/core/layout.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { cutPlan, keepPacks, recordPacks } from '../src/make/nest.ts';
import { printMap } from '../src/make/paper.ts';

const sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));

test('a surface is laid out once, and again after any change that moves its pieces, also one made in place', () => {
  const job = sample('kitchen-backsplash'), l = job.layers.find(l => l.type === 'field') as FieldLayer, id = l.surface, one = layoutSurface(job, id);
  assert.equal(layoutSurface(job, id), one); assert.equal(layoutSurface({ ...job, name: job.name, offer: { ...job.offer, validDays: 3 }, views: [] }, id), one);
  const { joint } = l; l.joint = joint + 2; const two = layoutSurface(job, id); assert.notEqual(two, one); assert.deepEqual(two, layAnew(job, id));
  l.joint = joint; assert.equal(layoutSurface(job, id), one);
  // The same in words, but other objects: pieces have to point to the materials of the job that asks.
  const copy = structuredClone(job), three = layoutSurface(copy, id); assert.notEqual(three, one); assert.ok(three.layers.every(x => copy.layers.includes(x.layer) && x.pieces.every(p => copy.materials.includes(p.material))));
  copy.surfaces.find(s => s.id === id)!.outline = copy.surfaces.find(s => s.id === id)!.outline.map(([x, y]) => [x * 1.1, y]); assert.ok(layoutSurface(copy, id).net > three.net);
});

test('an arrangement made elsewhere is found here, and gives the same buying list', () => {
  const job = sample('rose-wall-bath'), packs = recordPacks(() => cutPlan(job)), list = jobTakeoff(job); assert.ok(packs.length > 5);
  keepPacks(structuredClone(packs)); const from = performance.now(), again = jobTakeoff(structuredClone(job)); assert.deepEqual(again, list);
  assert.equal(recordPacks(() => cutPlan(job)).length, packs.length); assert.ok(performance.now() - from < 3000);
  // Another gap is another arrangement, not the old one.
  const wide = { ...job, rules: { ...job.rules, cutGap: job.rules.cutGap + 40 } }; assert.ok(!recordPacks(() => cutPlan(wide)).some(([k]) => packs.some(([old]) => old === k)));
});

test('the numbers of a map are placed when it is printed, and there are as many as pieces', () => {
  const job = sample('entryway'), [map] = cutPlan(job).maps, print = printMap(job, map, 'letter'), { drawing } = print.drawings[0];
  assert.ok(Object.getOwnPropertyDescriptor(drawing, 'texts')!.get); assert.equal(drawing.texts.length, map.pieces.length); assert.equal(drawing.texts, drawing.texts);
});

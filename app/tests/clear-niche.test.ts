// A niche in star and cross or fish scale tile: there are no straight joints to end at, so a place and size without slivers is looked for (core/clearNiche.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearNiche } from '../src/core/clearNiche.ts';
import { narrowOn, resize } from '../src/core/fitted.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob } from '../src/core/job.ts';

const tub = readJob(readFileSync(new URL('../samples/white-star-tub.json', import.meta.url), 'utf8')), wall = 'tub-surround-back-wall', niche = tub.surfaces.find(s => s.id === wall)!.openings.find(o => o.type === 'niche')!;

test('a 16 in niche that leaves slivers in star and cross finds a place and size near it without any', () => {
  const box = { x0: 863.6, y0: 749.3, x1: 1270, y1: 1155.7 }, job = resize(tub, wall, niche.id, box).job, was = narrowOn(job, [wall]); assert.ok(was > 0);
  const start = Date.now(), to = clearNiche(job, wall, niche.id)!; assert.equal(to.was, was); assert.equal(to.now, 0); assert.ok(Date.now() - start < 15000);
  assert.equal(narrowOn(resize(job, wall, niche.id, to.box).job, [wall]), 0);
  const w = to.box.x1 - to.box.x0, h = to.box.y1 - to.box.y0; assert.ok(w > 270 && w < 542 && h > 270 && h < 542, `${w} x ${h}`); assert.ok(Math.abs((to.box.x0 + to.box.x1) / 2 - 1066.8) <= 101.7 && Math.abs((to.box.y0 + to.box.y1) / 2 - 952.5) <= 158.9);
});

test('a niche that leaves nothing narrow stays as it is, and one of a fixed size is not touched', () => {
  assert.equal(clearNiche(tub, wall, niche.id), null); assert.ok(bounds([niche.outline]).x1 > 0); assert.equal(clearNiche(tub, wall, 'nothing'), null);
});

test('one that fits between two studs is not made wider than that', () => {
  for (const x of [820, 850, 880]) for (const y of [700, 740]) { const job = resize(tub, wall, niche.id, { x0: x, y0: y, x1: x + 360, y1: y + 360 }).job, to = clearNiche(job, wall, niche.id); if (to) assert.ok(to.box.x1 - to.box.x0 <= 369 && to.now < to.was, `${x} ${y}`); }
});

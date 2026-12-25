// The sizes of the cuts on a drawing never cover each other, an opening or a distance, however small the drawing is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bounds, type Box } from '../src/core/geometry.ts';
import { readJob } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { edgeCuts } from '../src/core/place.ts';
import { boxOf, covers, placeCuts } from '../src/ui/cutLabels.ts';

for (const name of ['kitchen-backsplash', 'walk-in-shower', 'entryway']) test(`no label covers another: ${name}`, () => {
  const job = readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8')); let seen = 0;
  for (const s of job.surfaces.filter(s => job.layers.some(l => l.surface === s.id && l.type === 'field'))) {
    const cuts = layoutSurface(job, s.id).layers.flatMap(l => l.layer.type === 'field' ? edgeCuts(job, l.layer, l.room, l.pieces) : []), b = bounds([s.outline]), openings = s.openings.map(o => bounds([o.outline]));
    for (const wide of [260, 700, 1400]) for (const besideOpenings of [false, true]) {
      const px = (b.x1 - b.x0) / wide, labels = placeCuts(cuts, { outline: s.outline, keepOff: openings, px, units: job.units, besideOpenings }), boxes: Box[] = [...labels.map(boxOf)];
      boxes.forEach((x, i) => { boxes.slice(i + 1).forEach(y => assert.ok(!covers(x, y), `${s.name} at ${wide} px`)); openings.forEach(o => assert.ok(!covers(x, o), `${s.name}: over an opening`)); });
      seen += labels.length;
    }
  }
  assert.ok(seen > 10, 'there are labels at all');
});

test('a narrow cut keeps its label where there is room for only one', () => {
  const edge = (small: boolean, size: number) => ({ from: [0, 0] as [number, number], to: [100, 0] as [number, number], inward: [0, 1] as [number, number], end: 'bottom' as const, sizes: [size], full: false, small, opening: undefined });
  const labels = placeCuts([edge(false, 80), edge(true, 12)] as unknown as Parameters<typeof placeCuts>[0], { outline: [[0, 0], [100, 0], [100, 60], [0, 60]], keepOff: [{ x0: 0, x1: 100, y0: 28, y1: 400 }], px: 1, units: 'mm', besideOpenings: false });
  assert.deepEqual(labels.map(l => l.cut.small), [true]);
});

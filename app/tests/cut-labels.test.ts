// The sizes of the cuts on a drawing never cover each other, an opening or a distance, however small the drawing is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bounds, type Box } from '../src/core/geometry.ts';
import { readJob } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { edgeCuts } from '../src/core/place.ts';
import { boxOf, covers, onShape, placeCuts } from '../src/ui/cutLabels.ts';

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

test('no label lies on a border or an inlay, and the edges behind a border still have their sizes', () => {
  const ring = { outer: [[0, 0], [100, 0], [100, 100], [0, 100]] as [number, number][], holes: [[[20, 20], [20, 80], [80, 80], [80, 20]] as [number, number][]] };
  assert.ok(onShape({ x0: 5, x1: 10, y0: 5, y1: 10 }, ring)); assert.ok(onShape({ x0: -5, x1: 105, y0: 40, y1: 50 }, ring), 'right across it'); assert.ok(!onShape({ x0: 30, x1: 70, y0: 30, y1: 70 }, ring), 'in its middle'); assert.ok(!onShape({ x0: 120, x1: 130, y0: 0, y1: 10 }, ring));
  for (const name of ['entryway', 'mural-wall']) {
    const job = readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8')), s = job.surfaces[0], { layers } = layoutSurface(job, s.id), b = bounds([s.outline]), drawn = layers.filter(l => l.layer.type !== 'field').flatMap(l => l.room), cuts = layers.flatMap(l => l.layer.type === 'field' ? edgeCuts(job, l.layer, l.room, l.pieces) : []); assert.ok(drawn.length);
    for (const wide of [360, 700, 1100]) {
      const labels = placeCuts(cuts, { outline: s.outline, keepOff: [], drawn, px: (b.x1 - b.x0) / wide, units: job.units, besideOpenings: false });
      for (const l of labels.filter(l => !l.cut.small)) assert.ok(!drawn.some(d => onShape(boxOf(l), d)), `${name} at ${wide} px: ${l.lines.join(' ')} lies on a drawing`);
      if (wide === 700) for (const end of ['left', 'right', 'top', 'bottom']) assert.ok(labels.some(l => l.cut.end === end), `${name}: the ${end} has a size`);
    }
  }
});

test('a narrow cut between a drain and the edge of the floor is written beside the drain, not past the drawing', () => {
  const cut = { from: [150, 20], to: [250, 20], inward: [0, -1], end: 'bottom', sizes: [22], full: false, small: true, opening: 'drain' }, drain = { x0: 150, x1: 250, y0: 20, y1: 40 };
  const [l, ...more] = placeCuts([cut] as unknown as Parameters<typeof placeCuts>[0], { outline: [[0, 0], [400, 0], [400, 300], [0, 300]], keepOff: [drain], px: 1, units: 'mm', besideOpenings: true }), b = boxOf(l);
  assert.equal(more.length, 0); assert.ok(b.x0 >= 0 && b.x1 <= 400 && b.y0 >= 0 && b.y1 <= 300, JSON.stringify(b)); assert.ok(!covers(b, drain)); assert.deepEqual(l.lead![0], [250, 20]);
});

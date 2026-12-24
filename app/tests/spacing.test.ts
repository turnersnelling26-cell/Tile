// Leveling clips, wedges and spacers: worked out by hand, held against the makers' own tables, and followed when the drawing changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { liveParts } from '../src/core/amounts.ts';
import { rect } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { clipsOn, putSpacing, spacedLayers, spacingGaps, spacingLines, spacingOf, withoutSpacing, type Leveler } from '../src/core/spacing.ts';
import { newField, newMaterial, newSurface, startedJob } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { catalog } from '../server/catalog.ts';

const all = catalog(), J = inches(1 / 16);
/** A wall of whole tiles, `across` by `up`, with joints between them and none round the edge; no waste. Sizes in inches. */
function wall(w: number, h: number, across: number, up: number, { joint = J, pattern = { type: 'grid' }, thick = 9 }: { joint?: number; pattern?: object; thick?: number } = {}): Job {
  const job = startedJob('t', 'T', 'in'), tile = { ...newMaterial('tile'), id: 'big', name: 'Big', size: [inches(w), inches(h)] as [number, number], thickness: thick }, s = newSurface('s', 'Wall', 'wall', across * inches(w) + (across - 1) * joint, up * inches(h) + (up - 1) * joint);
  const layer = { ...newField('f', 'Tile', 's', 'big'), joint, edgeJoint: 0, pattern: pattern as FieldLayer['pattern'] };
  return readJob(writeJob({ ...job, materials: [...job.materials, tile], surfaces: [s], layers: [layer], rules: { ...job.rules, wastePercent: 0 } }));
}
const put = (job: Job, system: Leveler, from = 15) => { const next = putSpacing(job, all, { system, from: inches(from) }); assert.deepEqual(readJob(writeJob(next)), next); return next; };
const list = (job: Job) => liveParts(job).map(p => [p.counts!.by, p.sku, p.count]);

test('a side takes the clips of the maker’s own table', () => {
  // 100 sq ft of whole tiles, each with half of its four sides, against what is printed.
  const per100 = (w: number, h: number, s: 'lash' | 'rls') => 14400 / (w * h) * (clipsOn(inches(w), s) + clipsOn(inches(h), s));
  assert.equal(per100(12, 24, 'lash') * 0.384, 96); assert.equal(per100(6, 24, 'lash') * 0.24, 96);
  for (const [size, printed] of [[16, 223], [24, 98], [36, 63], [48, 46]]) { const n = per100(size, size, 'rls'); assert.ok(n >= printed && n < printed * 1.1, `${size}: ${n} for ${printed}`); }
});

test('clips, wedges and spacers of a wall counted by hand', () => {
  // 4 x 3 tiles of 24 x 12 in. Upright joints: 3 in each of 3 rows, 12 in long, 2 clips. Level ones: 4 in each of 2, 24 in long, 3 clips. 18 + 24 = 42.
  const job = wall(24, 12, 4, 3), [l] = spacedLayers(job); assert.equal(l.sides.length, 34); assert.equal(l.meets, 6);
  const lash = put(job, 'lash'); assert.deepEqual(list(lash), [['clips', '99730Q', 1], ['wedges', '99726Q', 1]]); assert.match(spacingLines(lash)[0], /42 clips, for/);
  // R.L.S.: 2 on either side, so 18 + 16.
  assert.match(spacingLines(job, { system: 'rls', from: inches(15) })[0], /34 clips/); assert.deepEqual(list(put(job, 'rls')).map(x => x[1]), ['LS250C116HD', 'LS250WEDGE']);
  // Without clips one cross in each of the 3 x 2 crossings.
  assert.deepEqual(list(put(job, 'none')), [['spacers', '10006Q', 1]]); assert.match(spacingLines(job, { system: 'none', from: 0 })[0], /6 spacers/);
  // Smaller tile than is leveled gets spacers.
  assert.deepEqual(list(put(job, 'lash', 30)).map(x => x[0]), ['spacers']);
});

test('a running bond has two corners for each tile, and a wide joint takes clips and spacers', () => {
  const job = wall(24, 12, 4, 3, { joint: inches(1 / 8), pattern: { type: 'running-bond', offset: 0.5 } }), [l] = spacedLayers(job);
  // Between two rows the upright joints of the one (3) and of the other (4) each end at a side.
  assert.equal(l.meets, 14); assert.deepEqual(list(put(job, 'lash')).map(x => x.slice(0, 2)), [['clips', '99730Q'], ['wedges', '99726Q'], ['spacers', '10026Q']]);
  assert.deepEqual(list(put(job, 'rls')).map(x => x.slice(0, 2)), [['clips', 'LS250C18HD'], ['wedges', 'LS250WEDGE']]);
});

test('the numbers follow the drawing, and what no longer fits is said', () => {
  const job = put(wall(24, 12, 4, 3), 'lash'), big = { ...job, surfaces: job.surfaces.map(s => ({ ...s, outline: rect(0, 0, 8 * inches(24) + 7 * J, 9 * inches(12) + 8 * J) })) };
  // 7 x 9 x 2 + 8 x 8 x 3 = 318 clips, in bags of 96.
  assert.deepEqual(list(big), [['clips', '99730Q', 4], ['wedges', '99726Q', 4]]); assert.deepEqual(spacingGaps(big), []);
  assert.deepEqual(list({ ...big, rules: { ...big.rules, wastePercent: 25 } }).map(x => x[2]), [5, 4], 'clips break, wedges do not');
  const wide = { ...job, layers: job.layers.map(l => ({ ...l, joint: inches(1 / 8) })) } as Job; assert.match(spacingGaps(wide).join(), /No spacer on the list for a joint of 1\/8 in.*Wall: Tile/); assert.ok(jobTakeoff(wide).gaps.some(g => /No spacer/.test(g)));
  assert.deepEqual(spacingGaps(put(wide, 'lash')), []); assert.match(spacingGaps(put(wall(24, 12, 2, 2, { joint: inches(1 / 4) }), 'rls')).join(), /No Raimondi R\.L\.S\. clip/);
  assert.deepEqual(list(put(wall(24, 24, 2, 2, { thick: 19 }), 'rls')).map(x => x[1]), ['LS200CLIPL', 'LS250WEDGE'], 'thick tile takes the large clip');
});

test('choosing again takes the place of the first choice, keeps prices, and it can all be taken off', () => {
  const first = put(wall(24, 12, 4, 3), 'lash'), priced = { ...first, parts: first.parts.map(p => ({ ...p, price: 20 })) };
  assert.deepEqual(put(priced, 'lash'), priced); assert.deepEqual(spacingOf(priced), { system: 'lash', from: inches(15) });
  assert.equal(put(priced, 'none').parts.length, 1); assert.deepEqual(withoutSpacing(priced).parts, []); assert.equal(spacingOf(withoutSpacing(priced)), null); assert.deepEqual(spacingGaps(withoutSpacing(priced)), []);
});

// What the AI designers met with compose: figures set by col and row went astray after the tile was moved, two recipes fought for one wall, turned tile counted the other way, and tile of another real size was dropped quietly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, numbersKept, recompose, stepsWords, type Composition } from '../src/core/compose.ts';
import type { FieldLayer, Job, Material, Pattern } from '../src/core/job.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';

const lay = (job: Job, id: string, pattern: Pattern['type'], more = {}) => cover(job, job.surfaces.find(s => s.id === id)!, job.materials.find(m => m.id === 'pale')!, { pattern, grout: job.materials.find(m => m.type === 'grout')!.id, ...more } as never).job;
function start(pattern: Pattern['type'], size: [number, number] = [100, 50], shape: Material['shape'] = 'rectangle', more = {}): Job {
  let job: Job = { ...startedJob('t', 'T', 'mm'), surfaces: ['a', 'b', 'n'].map(id => newSurface(id, id.toUpperCase(), 'wall', 2000, 1500)), layers: [] }; const one = job.materials.find(m => m.id === 'sand-matte-12x12')!;
  job = { ...job, materials: [...job.materials, ...['dark', 'pale'].map((id, i): Material => ({ ...one, id, name: id, color: ['#222222', '#dddddd'][i], shape, size }))] };
  for (const s of job.surfaces) job = lay(job, s.id, pattern, more); return job;
}
const layer = (job: Job, id: string) => job.layers.find(l => l.surface === id && l.type === 'field') as FieldLayer, move = (job: Job, dx: number, dy: number, on = ['a', 'b', 'n']): Job => ({ ...job, layers: job.layers.map(l => l.type === 'field' && on.includes(l.surface) ? { ...l, origin: [l.origin[0] + dx, l.origin[1] + dy] } : l) });
/** The middles of the dark tiles, in order. */
const dark = (job: Job, id = 'a') => layoutSurface(job, id).layers[0].pieces.filter(p => p.material.id === 'dark').map(p => [0, 1].map(k => p.whole.reduce((n, q) => n + q[k], 0) / p.whole.length)).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
const near = (got: number[][], want: number[][], far: number, what: string) => { assert.equal(got.length, want.length, what); got.forEach((p, i) => assert.ok(Math.hypot(p[0] - want[i][0], p[1] - want[i][1]) <= far, `${what}: ${p} is not at ${want[i]}`)); };
/** A cross round one tile in the middle, by numbers. */
const cross = (job: Job, on = ['a'], more: Partial<Composition> = {}) => { const { center: c } = compose(job, { surfaces: on, unit: 1, paint: [{ tiles: ['pale'] }] }); return compose(job, { surfaces: on, unit: 1, paint: [{ tiles: ['pale'] }, { tiles: ['dark'], where: `col == ${c!.col} && abs(row - ${c!.row}) < 5 || row == ${c!.row} && abs(col - ${c!.col}) < 4` }], keepNumbers: true, ...more }); };

test('a figure set by col and row stays where it was when the tile starts elsewhere', () => {
  for (const [what, job, step] of [['grid', start('grid'), [103, 53]], ['bond', start('running-bond'), [103, 53]], ['thirds', start('running-bond', [100, 50], 'rectangle', { offset: 1 / 3 }), [103, 53]], ['hexagon', start('hexagon', [80, 80], 'hexagon'), [83, 72]], ['turned', start('grid', [100, 50], 'rectangle', { turned: 90 }), [53, 103]]] as [string, Job, number[]][]) {
    const made = cross(job).job, was = dark(made); assert.equal(was.length, 15, what); const l = layer(made, 'a'), p = compose(made, { surfaces: ['a'], unit: 1, paint: [{ tiles: ['pale'] }] });
    // The same lattice named from another tile: every tile of the figure is found again. In a bond an odd number of rows goes with part of a tile aside.
    const joint = l.joint, W = 100 + joint, H = 50 + joint, w = 80 + joint, by: [number, number] = what === 'grid' ? [5 * W, -7 * H] : what === 'bond' ? [2.5 * W, 7 * H] : what === 'thirds' ? [W / 3, H] : what === 'hexagon' ? [w / 2, 3 * w * Math.sqrt(3) / 2] : [3 * H, 2 * W];
    const next = move(made, ...by), again = recompose(next); near(dark(again.job), was, 0.6, what); assert.match(again.said[0], /The numbers it was written with are kept/); near([[again.center!.x, again.center!.y]], [[p.center!.x, p.center!.y]], 0.6, what);
    assert.match(numbersKept(next, [l.id]).join(), /keeps the numbers it was written with/); assert.deepEqual(numbersKept(made, [l.id]), []); assert.deepEqual(recompose(again.job).job, again.job, what);
    // Moved by less than a tile, it goes along to the nearest one.
    const bit = recompose(move(made, step[0] * 0.3, step[1] * 0.3)).job; near(dark(bit), was, 0.5 * Math.hypot(...step), `${what}, a little`);
    assert.deepEqual(readJob(writeJob(again.job)), again.job);
  }
});
test('each wall keeps its own numbers, also when only one of them is moved', () => {
  const made = cross(start('grid'), ['a', 'b'], {}).job, all = [dark(made), dark(made, 'b')]; assert.ok(all.every(x => x.length > 2)); const l = layer(made, 'b').joint, now = recompose(move(made, 4 * (100 + l), 6 * (50 + l), ['b'])).job; near(dark(now), all[0], 0.6, 'a'); near(dark(now, 'b'), all[1], 0.6, 'b');
});
test('a recipe without a note of where it counts from gives what it gave, and says so', () => {
  const job = start('grid'), old = cross(job, ['a'], { keepNumbers: false }).job; assert.equal(old.composed![0].shapes, undefined); const moved = move(old, 0, 6 * (50 + layer(old, 'a').joint)), again = recompose(moved); assert.notDeepEqual(dark(again.job), dark(old)); assert.deepEqual(layer(again.job, 'a').swaps, layer(old, 'a').swaps);
  assert.match(again.said.join(), /made without a note of where they were counted from/); assert.equal(again.job.composed![0].shapes, undefined); const anew = recompose(moved, { paint: old.composed![0].paint as Composition['paint'] }).job; assert.ok(anew.composed![0].shapes); assert.doesNotMatch(recompose(anew).said.join(), /without a note/);
  assert.equal(compose(job, { surfaces: ['a'], unit: 1, paint: [{ tiles: ['dark'], where: 'y > 300' }], keepNumbers: true }).job.composed![0].shapes, undefined, 'nothing is noted where nobody counts');
});
test('tile of another size in its place: the numbers mean other tiles, and that is said first', () => {
  const made = cross(start('grid')).job, other: Job = { ...made, materials: made.materials.map(m => m.id === 'dark' || m.id === 'pale' ? { ...m, size: [150, 75] } : m) }; const again = recompose(other); assert.match(again.said[0], /^LOOK AT THE FIGURES/); assert.match(numbersKept(other, [layer(other, 'a').id]).join(), /write those formulas anew/); assert.doesNotMatch(recompose(again.job).said.join(), /LOOK AT/);
});
test('the same walls composed with another list of what goes along: the later one takes over and says it', () => {
  const job = start('grid'), one = compose(job, { surfaces: ['a'], along: ['b', 'n'], unit: 1, paint: [{ tiles: ['dark'] }] }).job, two = compose(one, { surfaces: ['a'], along: ['n'], unit: 1, paint: [{ tiles: ['pale'] }] });
  assert.equal(two.job.composed!.length, 1); assert.deepEqual(two.job.composed![0].along, ['n']); assert.match(two.said.join(), /takes the place of what was composed over the same walls together with b\. It keeps the colors it has/); assert.equal(dark(recompose(two.job).job).length, 0); assert.ok(dark(recompose(two.job).job, 'b').length > 100);
  const by = recompose(one, { surfaces: ['a'], along: ['n'] }); assert.equal(by.job.composed!.length, 1); assert.match(by.said.join(), /no longer part of the picture/); assert.doesNotMatch(recompose(one).said.join(), /takes the place/);
});
test('turned tile says that col counts up and row across', () => {
  const job = start('grid', [100, 50], 'rectangle', { turned: 90 }), said = stepsWords(job, layer(job, 'a'), 1)!; assert.match(said, /CAREFUL: this tile lies turned, so col counts UP and row counts ACROSS/); assert.doesNotMatch(stepsWords(start('grid'), layer(start('grid'), 'a'), 1)!, /CAREFUL/);
});
test('tile of the same name and another real size is named first, with both sizes', () => {
  const job = start('grid', [152.4, 76.2]), other: Job = { ...job, materials: [...job.materials, { ...job.materials.find(m => m.id === 'dark')!, id: 'rival', name: 'Rival 3 x 6', size: [149.9, 74.9] }] }, made = compose(other, { surfaces: ['a'], unit: 1, paint: [{ tiles: ['pale', 'rival'], tone: 'y / h' }] });
  assert.match(made.said[0], /^NOT LAID: Rival 3 x 6 \(rival\) is 5\.9 x 2\.95 in \(149\.9 x 74\.9 mm\)\. The tile that lies there, pale, is 6 x 3 in/); assert.match(made.said[0], /find_products with “tones”/);
  assert.doesNotMatch(compose(job, { surfaces: ['a'], unit: 1, paint: [{ tiles: ['pale', 'dark'], tone: '0', spread: 0 }] }).said.join(), /NOT LAID/);
});

// Tile that ends along its own outlines (core/drift.ts), alone and with another tile cut round it, and the outline of many tiles (core/outline.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { narrowPieces } from '../src/core/checks.ts';
import { compose, ComposeError, driftedFrom } from '../src/core/compose.ts';
import { drift, type Drift } from '../src/core/drift.ts';
import { area, bounds, intersect, offset, ringArea, type Ring } from '../src/core/geometry.ts';
import type { FieldLayer, Job, Material, Pattern } from '../src/core/job.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { outlineOf } from '../src/core/outline.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { takeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';

function wall(shape: Material['shape'], size: [number, number], pattern: Pattern['type'], more: Partial<Material> = {}): Job {
  let job: Job = { ...startedJob('t', 'T', 'in'), surfaces: [newSurface('wall', 'Wall', 'wall', inches(72), inches(40))], layers: [] };
  const one = job.materials.find(m => m.id === 'sand-matte-12x12')!, make = (id: string, size: [number, number], shape: Material['shape'], more: Partial<Material> = {}): Material => ({ ...one, id, name: id, size: [inches(size[0]), inches(size[1])], shape, ...more });
  job = { ...job, materials: [...job.materials, make('figure', size, shape, more), make('subway', [6, 3], 'rectangle')] };
  return cover(job, job.surfaces[0], job.materials.find(m => m.id === 'figure')!, { pattern, grout: job.materials.find(m => m.type === 'grout')!.id }).job;
}
const run = (job: Job, more: Partial<Drift> = {}) => drift(job, { surfaces: ['wall'], unit: inches(1), where: 'y < 24', ...more });
const own = (job: Job, id: string) => layoutSurface(job, 'wall').layers.find(l => l.layer.type === 'field' && l.layer.material === id)!, up = (r: Ring) => { const b = bounds([r]); return (b.y0 + b.y1) / 2; };
type Kind = [Material['shape'], [number, number], Pattern['type'], Partial<Material>?];
const HEX: Kind = ['hexagon', [6, 6], 'hexagon'];

test('the outline of cells is what they cover, with holes and where rows are offset', () => {
  const box = (x: number, y: number, w = 10): Ring => [[x, y], [x + w, y], [x + w, y + 10], [x, y + 10]], cells = [box(0, 0), box(10, 0), box(20, 0), box(0, 10), box(20, 10), box(0, 20), box(10, 20), box(20, 20)], [o, ...rest] = outlineOf(cells);
  assert.equal(rest.length, 0); assert.equal(o.holes.length, 1); assert.ok(Math.abs(area([o]) - 800) < 0.01);
  const rows = outlineOf([box(0, 0, 20), box(20, 0, 20), box(10, 10, 20), box(30, 10, 20)]); assert.equal(rows.length, 1); assert.ok(Math.abs(area(rows) - 800) < 0.01); assert.equal(outlineOf([box(0, 0), box(10, 10)]).length, 2, 'parts that touch at a corner stay two');
});
test('a free edge leaves whole tiles out everywhere, and counts in the buying list', () => {
  for (const [shape, size, pattern, more] of [HEX, ['fish-scale', [5, 5], 'fish-scale'], ['picket', [3, 9], 'picket', { point: inches(1.2) }]] as Kind[]) {
    const was = wall(shape, [...size], pattern, more), { job, layers: [said] } = run(was), l = own(job, 'figure'), all = own(was, 'figure').pieces;
    assert.equal(job.layers.length, 1); assert.deepEqual(l.pieces.map(p => p.tile).sort(), all.filter(p => up(p.whole) < inches(24)).map(p => p.tile).sort(), shape);
    const top = l.pieces.filter(p => up(p.whole) > inches(18)); assert.ok(top.every(p => !p.cut || bounds([p.shape.outer]).x0 < 5 || bounds([p.shape.outer]).x1 > inches(72) - 5), `${shape}: only the sides of the wall cut the top row`);
    assert.equal(said.behind, null); assert.ok(l.sheets === undefined); const b = area(l.grouted), t = l.pieces.reduce((n, p) => n + p.area, 0); assert.ok(b > t && b < t * 1.12, `${shape}: grout fills the joints only, ${b / t}`);
    const buy = (j: Job) => takeoff(j, 'wall')[0].order; assert.ok(buy(job) < buy(was) * 0.75, `${shape}: ${buy(job)} of ${buy(was)}`);
    assert.deepEqual(readJob(writeJob(job)), job); assert.equal(run(job).job.layers[0].type === 'field' && (run(job).job.layers[0] as FieldLayer).kept!.omit.length, (job.layers[0] as FieldLayer).kept!.omit.length, 'again gives the same');
    const back = run(job, { where: '1' }).job; assert.deepEqual(back.layers, was.layers, 'and all of it can come back');
  }
});
test('hexagons drift into subway tile, cut round them a joint away and without slivers', () => {
  const start = Date.now(), { job, layers: [said] } = run(wall(...HEX), { where: 'smooth(46, 20, x)', into: { tile: 'subway', pattern: 'running-bond' } });
  assert.ok(Date.now() - start < 20000); assert.ok(said.round > 10, `${said.round}`); const hex = own(job, 'figure'), sub = own(job, 'subway');
  const over = area(intersect(sub.pieces.map(p => p.shape), hex.pieces.flatMap(p => offset([p.shape], hex.layer.joint - 0.05)))); assert.ok(over < 20, `a joint between: ${over}`);
  const net = inches(72) * inches(40), laid = [...hex.pieces, ...sub.pieces].reduce((n, p) => n + p.area, 0); assert.ok(laid > net * 0.92 && laid < net, `${laid / net}`);
  assert.ok(narrowPieces(job, layoutSurface(job, 'wall')).length <= 3); assert.ok(sub.pieces.every(p => !p.shape.holes.length && p.area > ringArea(p.whole) / 20));
});
test('cubes stay whole cubes', () => {
  const job = run(wall('diamond', [6 * Math.sqrt(3) / 2, 3], 'cubes'), { where: 'smooth(46, 20, x)', into: { tile: 'subway' } }).job, l = own(job, 'figure'), by = new Map<string, number>(); for (const p of l.pieces) if (!p.cut) by.set(p.tile.split(':').slice(0, 2).join(':'), (by.get(p.tile.split(':').slice(0, 2).join(':')) ?? 0) + 1);
  assert.ok(by.size > 20); assert.ok([...by].filter(([, n]) => n === 3).length > by.size * 0.6);
});
test('a composed wall keeps its colors when it ends freely, also those of tiles that come back', () => {
  const was = wall(...HEX), other = { ...was.materials.find(m => m.id === 'figure')!, id: 'other', name: 'Other' }, made = compose({ ...was, materials: [...was.materials, other] }, { surfaces: ['wall'], unit: inches(1), paint: [{ tiles: ['figure', 'other'], tone: 'x / w' }] }).job, free = run(made).job;
  assert.deepEqual(driftedFrom(free)!.surfaces, []); const again = compose(free, { surfaces: ['wall'], unit: inches(1), paint: [{ tiles: ['figure', 'other'], tone: 'x / w' }] }); assert.equal(again.tiles.reduce((n, t) => n + t.count, 0), new Set(layoutSurface(free, 'wall').layers[0].pieces.map(p => p.tile)).size);
  assert.deepEqual(run(again.job, { where: '1' }).job.layers, made.layers);
});
test('what cannot be is said', () => {
  assert.throws(() => run(wall(...HEX), { where: 'above(hill)' }), ComposeError); assert.throws(() => run(wall(...HEX), { where: '0' }), /leaves no tile at all/); assert.throws(() => run(wall(...HEX), { into: { tile: 'nothing' } }), /no tile “nothing”/); assert.throws(() => drift(wall(...HEX), { surfaces: ['roof'], unit: 1, where: '1' }), /no surface “roof”/);
});
test('the installer sets the figure first and cuts the second tile round it, in both languages', () => {
  const job = run(wall(...HEX), { where: 'smooth(46, 20, x)', into: { tile: 'subway', pattern: 'running-bond' } }).job, html = packageHtml(job, 'today'); assert.deepEqual(job.layers.map(l => l.name), ['Second tile', 'Field tile']);
  const first = html.indexOf('Field tile: snap the red lines'), then = html.indexOf('Field tile: set all of it first. Second tile: hold each tile'), last = html.indexOf('Second tile: snap the red lines'); assert.ok(first > 0 && then > first && last > then, `${first} ${then} ${last}`);
  const es = speak(html, job, 'es'); assert.match(es.html, /póngalo todo primero/); assert.match(es.html, /esquinas interiores, con amoladora/); assert.doesNotMatch(packageHtml(wall(...HEX), 'today'), /set all of it first/);
});

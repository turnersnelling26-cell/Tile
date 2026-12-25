// Real mosaic sheets and shaped tile of the catalog: penny rounds, pebbles, octagon and dot, basketweave and the like, from their name to the buying list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { narrowPieces } from '../src/core/checks.ts';
import { area, bounds, crossesItself, intersect, offset, poly, ringArea, type Ring } from '../src/core/geometry.ts';
import { checkJob, readJob, writeJob, type FieldLayer, type Job, type Material, type Pattern } from '../src/core/job.ts';
import { cutToArea, layoutSurface } from '../src/core/layout.ts';
import { newsOf } from '../src/core/news.ts';
import { pebbleAt } from '../src/core/pebble.ts';
import { joinCatalog, materialType, useProduct } from '../src/core/products.ts';
import { layingOf } from '../src/core/sheeted.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { faceArea } from '../src/core/tileShape.ts';
import { inches } from '../src/core/units.ts';
import { wear, wearFirst } from '../src/core/wear.ts';
import { packageHtml } from '../src/install/package.ts';
import { buildScene } from '../src/view/scene.ts';

const near = (a: number, b: number, off = 0.01, what = '') => assert.ok(Math.abs(a - b) <= off, `${what} ${a} is not ${b}`);
const dir = new URL('../src/catalog/', import.meta.url), c = joinCatalog(readdirSync(dir).map(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))).filter(f => f.products));
const find = (id: string) => { const p = c.products.find(p => p.id === id); assert.ok(p, id); return p; };
const OCTAGON = 'daltile-octagon-dot-matte-octagon-black-dot-mosaic-2', WEAVE = 'daltile-divinium-matte-basketweave-mosaic-1-x-3', PENNY = 'daltile-famed-matte-penny-rounds-mosaic-3-4-x-3-4', PEBBLES = 'daltile-decorative-accents-tumbled-river-pebble-mosaic';
const FOOT = 304.8;
/** A bare floor of so many feet each way. */
const floor = (w: number, h: number): Job => { const job = newJob('t', 'T', 'in'); job.surfaces = [newSurface('f', 'Floor', 'floor', w * FOOT, h * FOOT)]; job.layers = []; return job; };
const lay = (job: Job, id: string, item = 0) => { const p = find(id), used = useProduct(job, c, p, p.items[item]); assert.equal(used.part, false); const m = used.job.materials.find(m => m.id === used.id)!; return { m, worn: wearFirst(used.job, 'f', m, used.job.materials.find(m => m.type === 'grout')!) }; };
const field = (job: Job) => job.layers.find(l => l.type === 'field') as FieldLayer;

test('penny rounds: circles in the hollows of the next row, with the joint between them and cells that fill the plane', () => {
  const m: Material = { ...floor(1, 1).materials.find(m => m.type === 'tile')!, shape: 'round', size: [20, 20], point: 0 }, l = { ...newField('l', 'T', 'f', m.id), pattern: { type: 'round' } as Pattern, joint: 3, edgeJoint: 0 }, room = [poly([[0, 0], [400, 0], [400, 300], [0, 300]])];
  const { pieces } = cutToArea(l, m, room), whole = pieces.filter(p => !p.cut), mid = (r: Ring) => { const b = bounds([r]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
  for (const p of whole) { const b = bounds([p.whole]); near(b.x1 - b.x0, 20); near(b.y1 - b.y0, 20); near(p.area, Math.PI * 100, Math.PI * 100 * 0.012); }
  const one = whole.find(p => mid(p.whole)[0] > 150 && mid(p.whole)[1] > 150)!, gaps = pieces.filter(p => p !== one).map(p => Math.hypot(...[0, 1].map(i => mid(p.whole)[i] - mid(one.whole)[i]) as [number, number])).sort((a, b) => a - b);
  for (const d of gaps.slice(0, 6)) near(d, 23, 1e-6); // six neighbors, all the same way off
  assert.ok(gaps[6] > 39);
  near(cutToArea(l, m, room, true).pieces.reduce((t, p) => t + p.area, 0), 120000, 1);
  near(faceArea(m, 3), 23 * 23 * Math.sqrt(3) / 2);
});

test('pebbles: none like the next, never closer than the joint, the same every time, and as many as their size says', () => {
  const m: Material = { ...floor(1, 1).materials.find(m => m.type === 'tile')!, shape: 'pebble', size: [38, 38], point: 0 }, l = { ...newField('l', 'T', 'f', m.id), pattern: { type: 'pebble' } as Pattern, joint: 4, edgeJoint: 0 }, room = [poly([[0, 0], [1200, 0], [1200, 900], [0, 900]])], { pieces } = cutToArea(l, m, room), cells = cutToArea(l, m, room, true).pieces;
  near(cells.reduce((t, p) => t + p.area, 0), 1200 * 900, 5);
  const whole = pieces.filter(p => !p.cut); assert.ok(whole.length > 500);
  assert.equal(new Set(whole.map(p => p.area.toFixed(1))).size > whole.length * 0.9, true);
  for (const p of whole) { assert.ok(!crossesItself(p.whole)); const b = bounds([p.whole]); assert.ok(b.x1 - b.x0 > 15 && b.x1 - b.x0 < 62, `${b.x1 - b.x0}`); }
  // Grown by a hair less than half the joint, no two of them touch.
  const some = whole.slice(200, 260), grown = some.map(p => offset([p.shape], 1.95));
  for (let i = 0; i < grown.length; i++) for (let j = 0; j < i; j++) near(area(intersect(grown[i], grown[j])), 0, 1e-3, `${some[i].tile} ${some[j].tile}`);
  near(ringArea(pebbleAt(3, 4, 38, 4).ring), ringArea(pebbleAt(3, 4, 38, 4).ring), 0); assert.notDeepEqual(pebbleAt(3, 4, 38, 4), pebbleAt(3, 5, 38, 4));
  const n = 1200 * 900 / faceArea(m, 4); near(cells.length, n, n * 0.12); // the ones cut at the edges count too
});

test('names are read only where the trade means one thing by them', () => {
  const how = (id: string) => { const p = find(id); return layingOf(p, p.items[0]); };
  assert.equal(how(PENNY)!.shape, 'round'); assert.deepEqual(how(PENNY)!.size, [inches(3 / 4), inches(3 / 4)]);
  assert.equal(how(PEBBLES)!.shape, 'pebble'); assert.match(how(PEBBLES)!.said[0], /a rule of our own/);
  assert.equal(how('daltile-color-wheel-mosaic-matte-penny-rounds-mosaic')!.said[0], 'Its page gives no size: 3/4 in across is assumed, as the name says');
  for (const p of c.products.filter(p => /random|petal|abstract|lattice|kaleidoscope|framed|intertwining/.test(p.name) && p.shape === 'other')) assert.equal(layingOf(p, p.items[0]), null, p.name);
  for (const p of c.products.filter(p => p.shape === 'rectangle' || p.shape === 'hexagon')) assert.equal(layingOf(p, p.items[0]), null);
  assert.equal(c.products.filter(p => p.shape === 'other' && p.kind !== 'tile-trim' && materialType(p, p.items[0])).length >= 45, true);
});

test('every one of them can be laid as it comes, reads back the same, and needs no stand-in', () => {
  const all = c.products.filter(p => p.shape === 'other' && layingOf(p, p.items[0])); let n = 0;
  for (const p of all) for (const i of p.items.slice(0, 2)) {
    if (!layingOf(p, i)) continue;
    const start = floor(2, 2), used = useProduct(start, c, p, i), m = used.job.materials.find(m => m.id === used.id)!, worn = wearFirst(used.job, 'f', m, start.materials.find(m => m.type === 'grout')!, false), job = checkJob(worn.job), laid = layoutSurface(job, 'f').layers[0]; n++;
    assert.ok(laid.pieces.length > 0, p.name); assert.deepEqual(readJob(writeJob(job)), job);
    assert.ok(!worn.added.some(m => /^Placeholder/.test(m.source)), p.name);
    assert.equal(newsOf(job, c).length, 0, p.name);
  }
  assert.ok(n > 60, `${n}`);
});

test('octagon and dot: the black dot comes along, and the floor is bought in whole sheets of one square foot', () => {
  const { m, worn } = lay(floor(5, 8), OCTAGON), l = field(worn.job), dot = worn.job.materials.find(x => l.pattern.type === 'octagon-dot' && x.id === l.pattern.others[0])!, sheet = worn.job.materials.find(x => x.id === l.soldAs)!;
  assert.equal(l.pattern.type, 'octagon-dot'); assert.equal(dot.color, '#1f1f20'); assert.equal(sheet.sku, '6501ODB2MT'); near(sheet.pack.area!, FOOT ** 2, 0.1);
  // Eight equal sides: the side of the octagon is as long as the dot and its two joints are wide between two of them.
  const eight = layoutSurface(worn.job, 'f').layers[0].pieces.find(p => p.material === m && !p.cut)!.whole, sides = eight.map((p, i) => Math.hypot(p[0] - eight[(i + 1) % 8][0], p[1] - eight[(i + 1) % 8][1])); for (const s of sides) near(s, inches(2) * (Math.SQRT2 - 1), 0.01);
  const list = jobTakeoff(worn.job).items, bought = list.filter(i => ['tile', 'set'].includes(i.material.type)); assert.equal(bought.length, 1); assert.equal(bought[0].material, sheet);
  assert.ok(bought[0].packs! >= 44 && bought[0].packs! <= 50, `${bought[0].packs}`); // 40 sqft with 10% waste, and the cut ones whole
  assert.ok(narrowPieces(worn.job, layoutSurface(worn.job, 'f')).every(p => p.material === m)); // a cut dot is no bad cut
  // A second floor in the same tile takes the same dot and sheet.
  const more = { ...worn.job, surfaces: [...worn.job.surfaces, newSurface('g', 'Hall', 'floor', 900, 900)] }, again = wearFirst(more, 'g', m, more.materials.find(x => x.type === 'grout')!); assert.equal(again.added.length, 0); assert.equal(again.job.materials.length, more.materials.length);
  checkJob(again.job); assert.match(packageHtml(again.job, '2026-12-24'), /6501ODB2MT/);
});

test('basketweave, and changing from and to tile that is made for one pattern', () => {
  const { m, worn } = lay(floor(4, 4), WEAVE), l = field(worn.job); assert.equal(l.pattern.type, 'basketweave'); assert.equal(l.soldAs, null); assert.equal(layoutSurface(worn.job, 'f').layers[0].note, null); // even joints
  const buy = jobTakeoff(worn.job).items.find(i => i.material.id === m.id)!; assert.ok(buy.packs! >= 18 && buy.packs! <= 20, `${buy.packs}`);
  const p = find(OCTAGON), used = useProduct(worn.job, c, p, p.items[0]), eight = wear(used.job, [l.id], { tile: used.job.materials.find(x => x.id === used.id)! }); assert.equal(eight.pattern, 'octagon-dot'); assert.ok(field(eight.job).soldAs);
  const gray = find('daltile-octagon-dot-matte-octagon-gray-dot-mosaic-2'), next = useProduct(eight.job, c, gray, gray.items[0]), other = wear(next.job, [l.id], { tile: next.job.materials.find(x => x.id === next.id)! }), of = field(other.job); // the same octagon, with another dot
  assert.equal(other.job.materials.find(x => of.pattern.type === 'octagon-dot' && x.id === of.pattern.others[0])!.color, '#94948f'); assert.notEqual(of.soldAs, field(eight.job).soldAs);
  const plain = wear(other.job, [l.id], { tile: other.job.materials.find(x => x.id === 'white-gloss-3x6')! }); assert.equal(field(plain.job).pattern.type, 'running-bond'); assert.equal(field(plain.job).soldAs, null); assert.equal(plain.added.length, 0);
  assert.throws(() => wear(worn.job, [l.id], { tile: m, pattern: 'herringbone' }), /does not fit this pattern/);
});

test('a pan of penny rounds and one of pebbles: quick, few narrow cuts, and drawn in 3D', () => {
  for (const id of [PENNY, PEBBLES]) {
    const start = performance.now(), { worn } = lay(floor(5, 3), id), layout = layoutSurface(worn.job, 'f'), took = performance.now() - start, narrow = narrowPieces(worn.job, layout), laid = layout.layers[0];
    assert.ok(took < 20000, `${id}: ${took} ms`); if (id === PEBBLES) assert.equal(narrow.length, 0); else assert.ok(narrow.length < laid.pieces.length * 0.05, `${narrow.length} of ${laid.pieces.length}`);
    assert.ok(laid.pieces.every(p => p.material.product === id)); assert.ok(buildScene(worn.job));
    console.log(`${id}: ${laid.pieces.length} pieces, ${narrow.length} narrow, ${Math.round(took)} ms`);
  }
});

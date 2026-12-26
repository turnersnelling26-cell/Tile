// Our own patterns laid on the tile of a job: turned so that they join, a border with its corners round them, other colors, and refused where the tile is not square.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { FIELDS_OF_OURS, laidPattern, laidSketch, layPattern, laySketch, patternCard, ringOf, secondChoice } from '../src/core/patternLay.ts';
import { newSketch, sketchSvg } from '../src/core/tileSketch.ts';
import { decorated } from '../src/core/prints.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { printHtml } from '../src/install/printPage.ts';
import { madeFor } from '../src/make/printFiles.ts';
import { firingPlan, kilnPrints, newMyKiln } from '../src/core/myKiln.ts';
import { patternList, putPattern, putPrint } from '../server/prints.ts';

const IN = 25.4;
function wall(size: [number, number] = [6, 6]): Job {
  const j = newJob('trial', 'Trial', 'in'), s = { ...newSurface('wall', 'Wall', 'wall', 63 * IN, 45 * IN), openings: [newOpening('niche', 'Niche', 'niche', 25 * IN, 18 * IN, 12 * IN, 12 * IN)] }, tile = { ...newMaterial('tile'), id: 'six', name: 'White', size: size.map(v => v * IN) as [number, number] }, w = { ...j, surfaces: [s], materials: [...j.materials, tile] };
  return { ...w, layers: [{ ...newField('field', 'Tile', 'wall', 'six', w.materials.find(m => m.type === 'grout')!.id), pattern: { type: 'grid' }, joint: 0, edgeJoint: 0, origin: [1.5 * IN, 1.5 * IN] }] } as Job;
}
const field = (j: Job) => j.layers[0] as FieldLayer, withBorder = FIELDS_OF_OURS.find(t => t.border && !t.mix)!, mixedWithBorder = FIELDS_OF_OURS.find(t => t.border && t.mix)!;

test('there are twenty or more, and every one can be laid, saved and read', () => {
  assert.ok(FIELDS_OF_OURS.length >= 20); for (const t of FIELDS_OF_OURS) { const { job } = layPattern(wall(), 'field', { id: t.id, way: t.ways - 1, colors: {} }, false), back = readJob(writeJob(job)); assert.deepEqual(back.prints![0].turns, t.turns); assert.equal(back.artworks![0].pattern!.id, t.id); assert.match(patternCard(t), /^<svg/); }
});
test('a border lies in the outermost whole tiles: every tile once, each side turned one more, no cut tile', () => {
  const { job, ids } = layPattern(wall(), 'field', { id: withBorder.id, way: 0, colors: {} }, true); assert.equal(ids.length, 3); const own = job.prints!.map(p => decorated(job, p, field(job))), names = own.flat().map(d => d.piece.tile); assert.equal(new Set(names).size, names.length);
  const ring = ringOf(job, field(job))!, all = layoutSurface(job, 'wall').layers[0].pieces, cut = new Set(all.filter(p => p.cut).map(p => p.tile)); assert.ok([...ring.straight.keys(), ...ring.corners.keys()].every(t => !cut.has(t))); assert.equal(ring.corners.size, 4); assert.equal(ring.rows[1] - ring.rows[0], 6); assert.equal(ring.cols[1] - ring.cols[0], 9);
  for (const [k, of] of [[1, ring.straight], [2, ring.corners]] as const) for (const m of madeFor(job, job.prints![k])) for (const t of m.tiles) assert.equal(t.turn, of.get(t.d.piece.tile), t.d.piece.tile);
});
test('a pattern of several drawings takes a border too, and is changed back to one drawing with it', () => {
  const t = mixedWithBorder, { job, ids } = layPattern(wall(), 'field', { id: t.id, way: 0, colors: {} }, true); assert.equal(ids.length, t.mates! + 1 + 2); const names = job.prints!.flatMap(p => decorated(job, p, field(job))).map(d => d.piece.tile); assert.equal(new Set(names).size, names.length);
  assert.equal(layPattern(job, 'field', { id: withBorder.id, way: 0, colors: {} }, false).job.prints!.length, 1);
});
test('the library begins with the best graded and ends with the weakest', () => {
  const ids = FIELDS_OF_OURS.map(t => t.id); assert.deepEqual(ids.slice(0, 6), ['lemon-grove', 'canal-carnation', 'sunflower-court', 'leaf-lens', 'palace-strap', 'star-and-cross']); assert.equal(ids.at(-1), 'ribbon-run'); assert.equal(new Set(ids).size, ids.length);
});
test('the second choice stands last, and can still be laid by its name', () => {
  const ids = FIELDS_OF_OURS.map(t => t.id), second = ids.filter(secondChoice); assert.deepEqual(second.toSorted(), ['chapel-cross', 'garden-walk', 'ginkgo-fall', 'half-moon', 'medina-star', 'mission-tulip', 'ribbon-run']); assert.deepEqual(ids.slice(-second.length), second); assert.ok(ids.length - second.length >= 15);
  for (const id of second) { const { job } = putPattern(wall(), { surfaces: ['wall'], pattern: { design: id } }); assert.equal(laidPattern(job, 'field')!.ask.id, id); assert.ok(patternList().includes(`- ${id}:`)); }
});
test('a drawn tile replaces the pattern, is found again to be changed, and its changed drawing replaces it', () => {
  const first = layPattern(wall(), 'field', { id: withBorder.id, way: 0, colors: {} }, true).job, made = { ...first, prints: first.prints!.map(p => ({ ...p, method: 'screen' })) }, stroke = { tool: 'brush' as const, color: 0, width: 8, points: [[10, 50], [90, 50]] as [number, number][], symmetry: 'four' as const, over: true }, s = { ...newSketch(), items: [stroke] };
  assert.equal(laidSketch(made, 'field'), null); const a = laySketch(made, 'field', sketchSvg(s), [[0]], 'Mine')!.job; assert.equal(a.prints!.length, 1); assert.equal(a.artworks!.length, 1); assert.equal(a.prints![0].method, 'screen');
  const back = laidSketch(readJob(writeJob(a)), 'field')!; assert.equal(back.name, 'Mine'); assert.deepEqual(back.sketch, s); const b = laySketch(a, 'field', sketchSvg({ ...back.sketch, items: [stroke, { ...stroke, color: 2 }] }), [[2, 3], [1, 0]], back.name)!.job;
  assert.equal(b.prints!.length, 1); assert.equal(b.artworks!.length, 1); assert.equal(b.prints![0].method, 'screen'); assert.equal(laidSketch(b, 'field')!.sketch.items.length, 2); assert.equal(laySketch(a, 'field', 'no drawing', [[0]], 'x'), null);
});
test('changed later: other colors, another drawing, and the method stays', () => {
  const t = withBorder, first = layPattern(wall(), 'field', { id: t.id, way: 0, colors: {} }, true).job, made = { ...first, prints: first.prints!.map(p => ({ ...p, method: 'screen' })) }, key = t.colors[1].key, next = layPattern(made, 'field', { id: t.id, way: 1, colors: { [key]: '#123456', none: '#ffffff' } }, false).job;
  assert.equal(next.prints!.length, 1); assert.equal(next.artworks!.length, 1); assert.equal(next.prints![0].method, 'screen'); assert.deepEqual(laidPattern(next, 'field')!.ask, { id: t.id, way: 1, colors: { [key]: '#123456' } }); assert.ok(next.artworks![0].data.includes('#123456'));
});
test('refused on tile that is not square, and said where lines will not meet', () => {
  assert.throws(() => layPattern(wall([12, 6]), 'field', { id: withBorder.id, way: 0, colors: {} }, false), /square tile/);
  const j = wall(), bond = { ...j, layers: [{ ...field(j), pattern: { type: 'running-bond', offset: 0.5 } }] } as unknown as Job; assert.match(layPattern(bond, 'field', { id: withBorder.id, way: 0, colors: {} }, true).said.join(' '), /straight grid/);
});
test('a program lists, lays and changes them', () => {
  assert.match(patternList(), /2\d patterns/); assert.ok(patternList('moorish').split('\n').length < patternList().split('\n').length); assert.match(patternList('zebra'), /The manners are/);
  const a = putPattern(wall(), { surfaces: ['wall'], pattern: { design: withBorder.id, border: true }, method: 'decal' }); assert.equal(a.ids.length, 3); assert.ok(a.job.prints!.every(p => p.method === 'decal'));
  const w = withBorder.colorWays[0], b = putPattern(a.job, { surfaces: ['wall'], pattern: { colors: w.id } }); assert.equal(b.ids.length, 3, 'the border stays'); assert.ok(Object.keys(laidPattern(b.job, 'field')!.ask.colors).length > 0);
  assert.throws(() => putPattern(wall(), { surfaces: ['wall'], pattern: { design: 'nope' } }), /no pattern/); assert.throws(() => putPattern(a.job, { surfaces: ['wall'], pattern: { colors: { nothing: '#111111' } } }), /Not a color/);
});
test('a pattern and its border are made, fired and taken off as one', () => {
  const a = putPattern(wall(), { surfaces: ['wall'], pattern: { design: withBorder.id, border: true } }).job, b = putPrint(a, { change: a.prints![0].id, method: 'glaze-paint', firings: [{ what: 'Glaze', cone: '06' }] }).job; assert.ok(b.prints!.every(p => p.method === 'glaze-paint' && p.firings?.length === 1));
  const paper = printHtml(b, field(b)); assert.equal(paper.match(/data-print-map/g)!.length, 1, 'one map'); assert.match(paper, />A<\/text>[\s\S]*>B<\/text>/); assert.match(paper, />C<\/text>/); assert.match(paper, /B: /);
  assert.equal(kilnPrints(b).length, 1); assert.equal(firingPlan(b, b.prints![0], newMyKiln()).batches[0].count, b.prints!.reduce((t, p) => t + decorated(b, p, field(b)).length, 0)); assert.equal(putPrint(b, { remove: b.prints![1].id }).job.prints, undefined);
});
test('a pattern of several drawings covers every tile once, mixed as its table says, and is changed and taken off as one', () => {
  const t = FIELDS_OF_OURS.find(t => t.mix && !t.border)!, { job, ids, said } = layPattern(wall(), 'field', { id: t.id, way: 0, colors: {} }, false), all = layoutSurface(job, 'wall').layers[0].pieces.map(p => p.tile); assert.equal(ids.length, t.mates! + 1); assert.match(said.join(' '), /drawings/);
  const own = job.prints!.map(p => decorated(job, p, field(job)).map(d => d.piece.tile)); assert.equal(own.flat().length, all.length); assert.equal(new Set(own.flat()).size, new Set(all).size);
  for (const [m, tiles] of own.entries()) for (const tile of tiles) { const [r, c] = tile.split(':').map(Number), mix = t.mix!, at = (v: number, n: number) => (v % n + n) % n; assert.equal(mix[at(r, mix.length)][at(c, mix[0].length)], m, tile); }
  const next = layPattern(job, 'field', { id: withBorder.id, way: 0, colors: {} }, false).job; assert.equal(next.prints!.length, 1); assert.equal(next.artworks!.length, 1); assert.equal(laidPattern(job, 'field')!.ask.id, t.id);
});
test('inside a border a pattern of four turned tiles begins with a whole flower', () => {
  const t = FIELDS_OF_OURS.find(t => t.border && t.turns.length === 2 && !t.mix)!, { job, said } = layPattern(wall(), 'field', { id: t.id, way: 0, colors: {} }, true), ring = ringOf(job, field(job))!, p = job.prints![0], [r, c] = [ring.rows[0] + 1, ring.cols[0] + 1], at = (v: number) => (v % 2 + 2) % 2;
  assert.deepEqual([p.turns[at(r)][at(c)], p.turns[at(r)][at(c + 1)], p.turns[at(r + 1)][at(c)], p.turns[at(r + 1)][at(c + 1)]], [2, 3, 1, 0]); assert.match(said.join(' '), /number of tiles up is odd/);
});

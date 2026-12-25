// The best start for herringbone, hexagon and tile on the diagonal, against sizes worked out by hand and against every start tried one by one (mm).
import test from 'node:test';
import assert from 'node:assert/strict';
import { withPattern } from '../src/core/companions.ts';
import { heightOn } from '../src/core/courses.ts';
import { ringArea, type Point, type Ring } from '../src/core/geometry.ts';
import { readJob, type FieldLayer, type Job, type Pattern, type Surface } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { cutsLine, edgeCuts } from '../src/core/place.ts';
import { shower } from '../samples/walk-in-shower.ts';
import { levelPattern, patternLevelProblems, repeatsOf, span } from '../src/core/repeats.ts';
import { bestStarts, bestWords, patternStart } from '../src/core/starts.ts';
import { findSurface } from '../src/core/surface.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';

const make = (w: number, h: number, type: Pattern['type'], size: [number, number], rotationDeg = 0): Job => {
  const job = newJob('t', 'T', 'mm'), tile = { ...newMaterial('tile'), id: 'tile', shape: type === 'hexagon' ? 'hexagon' as const : 'rectangle' as const, size, thickness: 8 }, grout = { ...newMaterial('grout'), id: 'grout' };
  const bare: Job = { ...job, materials: [tile, grout], surfaces: [newSurface('s', 'Floor', 'floor', w, h)] }, made = withPattern(bare, { ...newField('l', 'Tile', 's', 'tile', 'grout'), joint: 3, edgeJoint: 0, rotationDeg, origin: [17, 5] }, type)!;
  return readJob(JSON.stringify({ ...bare, materials: [...bare.materials, ...made.added], layers: [made.layer] }));
};
const at = (job: Job, origin: Point): Job => ({ ...job, layers: [{ ...job.layers[0] as FieldLayer, origin }] });
const around = (r: Ring) => r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0), stout = (r: Ring) => ringArea(r) / around(r);
/** Pieces under a quarter of a tile, counted here on their own: area by outline against the whole tile. */
const small = (job: Job, id = 's') => layoutSurface(job, id).layers.flatMap(l => l.pieces).filter(p => p.cut && stout(p.shape.outer) < stout(p.whole) / 4).length;
const line = (job: Job) => { const { layer, room, pieces } = layoutSurface(job, 's').layers[0]; return cutsLine(job, edgeCuts(job, layer as FieldLayer, room, pieces)); };

test('a pattern is moved by its repeat onto itself, and by nothing shorter', () => {
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`), cell = ([a, b]: [Point, Point]) => Math.abs(a[0] * b[1] - a[1] * b[0]);
  // The area of one repeat is that of the tiles in it with their joints: one hexagon, two tiles of herringbone, one square, four of a basket of two.
  for (const [type, size, turn, area] of [['hexagon', [100, 100], 0, 103 * 103 * Math.sqrt(3) / 2], ['herringbone', [300, 75], 0, 2 * 303 * 78], ['herringbone', [300, 75], 45, 2 * 303 * 78], ['grid', [300, 300], 45, 303 * 303], ['basketweave', [153, 75], 0, 4 * 156 * 78]] as const) {
    const job = make(2000, 1500, type, [...size], turn), l = job.layers[0] as FieldLayer, r = repeatsOf(job, l)!; near(cell(r), area);
    // The same cuts after either move, and every start has its like within the box that is searched.
    for (const [x, y] of r) assert.equal(small(at(job, [l.origin[0] + x, l.origin[1] + y])), small(job)); const [w, h] = span(r); assert.ok(w * h >= area - 0.01);
  }
  assert.equal(repeatsOf(make(500, 500, 'grid', [100, 100]), { ...make(500, 500, 'grid', [100, 100]).layers[0] as FieldLayer, pattern: { type: 'random-bond', least: 0.2, most: 0.5, seed: 1 } }), null);
});

test('no start leaves fewer small pieces than the one it finds', () => {
  for (const [type, size, turn] of [['hexagon', [200, 200], 0], ['herringbone', [300, 75], 0], ['herringbone', [300, 75], 45], ['grid', [300, 300], 45]] as const) {
    const job = make(1530, 1270, type, [...size], turn), l = job.layers[0] as FieldLayer, found = patternStart(job, 'l')!, [w, h] = span(repeatsOf(job, l)!), now = small(found.job); let least = Infinity;
    for (let i = 0; i < 24; i++) for (let j = 0; j < 16; j++) least = Math.min(least, small(at(job, [w * i / 24, h * j / 16])));
    assert.ok(now <= least + 1, `${type} ${turn}: ${now} small, and ${least} can be had`); assert.ok(found.now <= found.was); assert.ok(now <= small(job));
    assert.deepEqual(patternStart(found.job, 'l')!.moved, [], 'found once, it stays');
  }
});

test('hexagons end as large as they can on both sides, and the sizes are read off the drawing', () => {
  // 1027 wide: 10 hexagons of 100 with 9 joints of 3. Every other row then ends in half ones, 51.5 less a joint's half on each side.
  const job = make(1027, 1000, 'hexagon', [100, 100]), before = line(job), best = patternStart(job, 'l')!, { room, pieces, layer } = layoutSurface(best.job, 's').layers[0], cuts = edgeCuts(best.job, layer as FieldLayer, room, pieces);
  for (const end of ['left', 'right'] as const) { const c = cuts.find(x => x.end === end)!; assert.ok(Math.min(...c.sizes) > 45, `${end} ${c.sizes}`); }
  assert.equal(best.now, 0); assert.notEqual(line(best.job), before); assert.match(before, /left .*mm.*right .*mm.*bottom .*mm.*top .*mm/);
});

test('two fair cuts at both ends win over a good one and a sliver', () => {
  // 1040 wide: the cuts at both ends of a row and nine repeats of 103 with one more joint of 3, so the two add up to 110. The next row is half a repeat, 51.5, further on. Whole ones at
  // one end would leave slivers of 10 at the other; 29 and 81 in one row, 80.5 and 29.5 in the next is the most the smallest can be.
  const best = patternStart(make(1040, 1000, 'hexagon', [100, 100]), 'l')!, { room, pieces, layer } = layoutSurface(best.job, 's').layers[0], cuts = edgeCuts(best.job, layer as FieldLayer, room, pieces);
  const [left, right] = (['left', 'right'] as const).map(end => Math.min(...cuts.find(x => x.end === end)!.sizes)); assert.ok(Math.min(left, right) > 28, `${left} ${right}`);
});

test('walls of a shower stay level with each other, and straight rows are still settled by their smallest cut', () => {
  const start = shower(), hex = { ...newMaterial('tile'), id: 'hex', shape: 'hexagon' as const, size: [203, 203] as [number, number], thickness: 8 }, walls = ['shower-back-wall', 'shower-left-wall', 'shower-right-wall'].filter(id => start.surfaces.some(s => s.id === id)); assert.equal(walls.length, 3);
  const job: Job = { ...start, materials: [...start.materials, hex], layers: start.layers.map((l, i) => l.type === 'field' && walls.includes(l.surface) ? { ...l, material: 'hex', pattern: { type: 'hexagon' }, trim: null, mix: null, soldAs: null, swaps: [], origin: [i * 31, i * 47] } as FieldLayer : l) };
  const on = (j: Job, s: string) => j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === s)!, up = (j: Job, a: string, b: string) => { const x = heightOn(findSurface(j, a) as Surface, findSurface(j, b), on(j, a).origin[1]) - on(j, b).origin[1]; return Math.abs(x); };
  // Hexagons at three heights are reported at both corners of the back wall, and put level without moving that one.
  const said = (j: Job, id = walls[0]) => patternLevelProblems(j, findSurface(j, id)); assert.equal(said(job).length, 2); assert.match(said(job)[0], /its pattern does not meet that on .*\. It is .* apart in height at the corner\./);
  const even = { ...job, layers: levelPattern(job, on(job, walls[0])) }; assert.deepEqual(walls.flatMap(w => said(even, w)), []); assert.deepEqual(on(even, walls[0]), on(job, walls[0])); assert.equal(on(even, walls[1]).origin[0], on(job, walls[1]).origin[0]);
  const count = (j: Job) => walls.reduce((n, w) => n + small(j, w), 0), all = bestStarts(job, job.layers.filter(l => l.type === 'field').map(l => l.id), true)!;
  assert.ok(up(all.job, walls[0], walls[1]) < 0.02 && up(all.job, walls[0], walls[2]) < 0.02); assert.ok(count(all.job) < count(job), `${count(job)} -> ${count(all.job)}`);
  assert.ok(all.rows && all.rest); assert.match(bestWords(all, 'in'), /smallest cut at an edge.* in\..*no straight rows: (no|\d+) small pieces? among \d+ cuts/i);
  // One wall alone: the others follow up or down only.
  const one = bestStarts(job, [on(job, walls[0]).id], false)!; assert.equal(on(one.job, walls[1]).origin[0], on(job, walls[1]).origin[0]); assert.ok(up(one.job, walls[0], walls[1]) < 0.02);
});

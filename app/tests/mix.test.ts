// Field tile of more than one material: patterns of several sizes, colors mixed in by a rule, and single tiles changed by hand. Counts are worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Mesh } from 'three';
import { area, bounds, intersect, rect, ringArea } from '../src/core/geometry.ts';
import { suggestStarts, openProblems } from '../src/core/checks.ts';
import { describeChanges } from '../src/core/changes.ts';
import { withPattern } from '../src/core/companions.ts';
import { alsoOn } from '../src/core/courses.ts';
import { checkJob, cutFrom, readJob, writeJob, type FieldLayer, type Job, type Material, type Mix, type Pattern } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { conflict, usedBy } from '../src/core/library.ts';
import { surfaceMark } from '../src/core/marks.ts';
import { misfit, onlyFitting, sameFace } from '../src/core/mix.ts';
import { apart, clipOf } from '../src/core/patterns.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { jobTakeoff, takeoff } from '../src/core/takeoff.ts';
import { setOut } from '../src/install/setout.ts';
import { packageHtml } from '../src/install/package.ts';
import { hatched } from '../src/install/sheet.ts';
import { surfaceCuts } from '../src/make/cutlist.ts';
import { buildScene } from '../src/view/scene.ts';
import { addMix } from './upgrade.ts';

const near = (a: number, b: number, off = 0.01, what = '') => assert.ok(Math.abs(a - b) <= off, `${what} ${a} is not ${b}`);
type FieldJob = Job & { layers: FieldLayer[] };
/** A floor of tile `size` with 3 mm joints, with `more` tiles: `red` and `blue` of the same size, and others by name and size. */
function floor(size: [number, number], pattern: Pattern, w: number, h: number, more: Record<string, [number, number]> = {}, patch: Partial<FieldLayer> = {}): FieldJob {
  const job = newJob('t', 'T', 'mm') as FieldJob, base: Material = { ...job.materials.find(m => m.id === 'sand-matte-12x12')!, id: 'main', name: 'Main', size, shape: pattern.type === 'hexagon' ? 'hexagon' : 'rectangle' };
  job.materials = [base, ...Object.entries({ red: size, blue: size, ...more }).map(([id, s]) => ({ ...base, id, name: id, size: s })), ...job.materials.filter(m => m.type === 'grout')];
  job.surfaces = [newSurface('s', 'Floor', 'floor', w, h)];
  job.layers = [{ ...newField('l', 'Tile', 's', 'main'), pattern, joint: 3, edgeJoint: 0, ...patch }];
  return checkJob(job) as FieldJob;
}
const counts = (job: Job) => { const t = takeoff(job, 's')[0]; return Object.fromEntries(t.kinds.map(k => [k.material.id, k.tiles])); };
const mixed = (mix: Mix, w = 600, h = 400) => floor([97, 97], { type: 'grid' }, w, h, {}, { mix });

test('every other tile, whole rows and one in so many are counted as by hand', () => {
  // 6 x 4 tiles of 97 with 3 mm joints.
  assert.deepEqual(counts(mixed({ type: 'alternate', material: 'red' })), { main: 12, red: 12 });
  assert.deepEqual(counts(mixed({ type: 'spaced', material: 'red', across: 1, up: 3, first: [0, 1] })), { main: 18, red: 6 }); // row 2 of 4; the next would be row 5
  const dots = mixed({ type: 'spaced', material: 'red', across: 2, up: 2, first: [1, 1] });
  assert.deepEqual(counts(dots), { main: 18, red: 6 });
  assert.deepEqual(layoutSurface(dots, 's').layers[0].pieces.filter(p => p.material.id === 'red').map(p => p.whole[0]).map(([x, y]) => [Math.round(x), Math.round(y)]).sort((a, b) => a[1] - b[1] || a[0] - b[0]),
    [[100, 100], [300, 100], [500, 100], [100, 300], [300, 300], [500, 300]]);
  // No two of the same color share a side in a checkerboard.
  const board = layoutSurface(mixed({ type: 'alternate', material: 'red' }), 's').layers[0].pieces;
  for (const p of board) for (const q of board) { const [a, b] = [p.whole[0], q.whole[0]]; if (Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - 100) < 1) assert.notEqual(p.material, q.material); }
});

test('scattered tile comes out near its share, always the same, and another way with another seed', () => {
  const at = (seed: number) => mixed({ type: 'scatter', shares: [{ material: 'red', percent: 20 }, { material: 'blue', percent: 10 }], seed }, 6000, 5000), one = counts(at(1));
  assert.equal(one.main + one.red + one.blue, 3000);
  // Chance alone moves 600 of 3000 by about 22, and 300 by about 16: four times that is allowed.
  near(one.red, 600, 88); near(one.blue, 300, 66);
  assert.deepEqual(counts(at(1)), one);
  const reds = (seed: number) => layoutSurface(at(seed), 's').layers[0].pieces.filter(p => p.material.id === 'red').map(p => p.tile).join(' ');
  assert.equal(reds(1), reds(1)); assert.notEqual(reds(1), reds(2));
  // Not in stripes: each row of 60 has some, and none has more than half.
  const byRow = Map.groupBy(reds(1).split(' '), k => k.split(':')[0]);
  assert.equal(byRow.size, 50); for (const row of byRow.values()) assert.ok(row.length >= 2 && row.length <= 30, String(row.length));
});

test('in hexagons every third tile differs and no two of them touch; in herringbone one direction does', () => {
  const hex = layoutSurface(floor([47, 47], { type: 'hexagon' }, 1500, 1300, {}, { mix: { type: 'alternate', material: 'red' } }), 's').layers[0].pieces;
  const mid = (p: typeof hex[number]) => { const b = bounds([p.whole]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; }, red = hex.filter(p => p.material.id === 'red').map(mid);
  near(red.length / hex.length, 1 / 3, 0.02);
  for (const [i, a] of red.entries()) for (const b of red.slice(i + 1)) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); assert.ok(d < 1 || d > 80, `two are ${d} apart`); } // neighbors are 50 apart
  for (const p of layoutSurface(floor([197, 97], { type: 'herringbone' }, 1500, 1300, {}, { mix: { type: 'alternate', material: 'red' } }), 's').layers[0].pieces) {
    const b = bounds([p.whole]); assert.equal(p.material.id, b.y1 - b.y0 > b.x1 - b.x0 ? 'red' : 'main');
  }
});

test('single tiles changed by hand stay with the pattern when it is moved, and win over the mix', () => {
  const swaps = [{ tile: '0:0', material: 'blue' }, { tile: '1:0', material: 'main' }], job = floor([97, 97], { type: 'grid' }, 600, 400, {}, { mix: { type: 'alternate', material: 'red' }, swaps });
  assert.deepEqual(counts(job), { blue: 1, red: 11, main: 12 }); // 0:0 was main and is blue; 1:0 was red and is main
  job.layers[0].origin = [100, 0];
  const blue = layoutSurface(job, 's').layers[0].pieces.filter(p => p.material.id === 'blue');
  assert.equal(blue.length, 1); assert.deepEqual(blue[0].whole[0], [100, 0]);
  // Laid again elsewhere they are left out, because they belong to a place.
  job.surfaces.push(newSurface('t', 'Other', 'floor', 600, 400));
  assert.deepEqual((alsoOn(job, job.layers[0], [job.surfaces[1]], () => 'm')[0] as FieldLayer).swaps, []);
});

test('patterns of several sizes use each tile as often as they should', () => {
  // Pinwheel of 197 and 97 with 3 mm joints: one of each in 200 x 200 + 100 x 100 = 50,000 mm². A floor of 5 x 4 m has 400 of them.
  const share = (job: Job) => { const l = layoutSurface(job, 's').layers[0], sum = new Map<string, number>(); for (const p of l.pieces) sum.set(p.material.id, (sum.get(p.material.id) ?? 0) + p.area / area([{ outer: p.whole, holes: [] }])); return sum; };
  const pin = share(floor([197, 197], { type: 'pinwheel', others: ['small'] }, 5000, 4000, { small: [97, 97] })); near(pin.get('main')!, 400, 3); near(pin.get('small')!, 400, 6);
  // Windmill of 197 x 97 round 97: four and one in 300 x 300. 6 x 3 m has 200 blocks, and starts on one.
  const mill = share(floor([197, 97], { type: 'windmill', others: ['small'] }, 6000, 3000, { small: [97, 97] })); near(mill.get('main')!, 800); near(mill.get('small')!, 200);
  // Four sizes on a module of 100: 2, 4, 2 and 4 in 600 x 600, so 200, 400, 200, 400 on 6 x 6 m.
  const four = share(floor([297, 197], { type: 'four-sizes', others: ['sq', 'half', 'small'] }, 6000, 6000, { sq: [197, 197], half: [97, 197], small: [97, 97] }));
  for (const [id, n] of [['main', 200], ['sq', 400], ['half', 200], ['small', 400]] as const) near(four.get(id)!, n, 1.5, id);
  // Rows of 97 and 47 high: 150 for both, so 10 of each in 1500; 1000 is 10 tiles of 97.
  const rows = floor([97, 97], { type: 'courses', others: ['low'], offset: 0 }, 1000, 1500, { low: [97, 47] }); assert.deepEqual(counts(rows), { main: 100, low: 100 });
  assert.equal(layoutSurface(rows, 's').layers[0].pieces.filter(p => p.cut).length, 0);
});

test('an octagon leaves its dot one joint on every side', () => {
  // Half of 30 and a joint of 3 make 18 from the middle of the dot to the clipped side: a leg of 18 x 1.41421 - 3 = 22.456.
  near(clipOf(30, 3), 22.4558, 0.001);
  const job = floor([97, 97], { type: 'octagon-dot', others: ['dot'] }, 1000, 1000, { dot: [30, 30] }), { pieces, about, note } = layoutSurface(job, 's').layers[0];
  const big = pieces.find(p => p.tile === '3:3')!, dot = pieces.find(p => p.tile === '4:4:dot')!;
  assert.equal(big.whole.length, 8); near(big.area, 97 * 97 - 2 * 22.4558 ** 2, 0.1); near(dot.area, 900, 0.01);
  // From the middle of the dot, at (398.5, 398.5), to the sloping side of the octagon below it on the left.
  const [p, q] = big.whole.filter(([x, y]) => x + y > 720), off = Math.abs((q[0] - p[0]) * (p[1] - 398.5) - (p[0] - 398.5) * (q[1] - p[1])) / Math.hypot(q[0] - p[0], q[1] - p[1]); near(off, 18, 0.001);
  assert.match(about!, /22\.5 mm clipped off its corners/); assert.equal(note, null);
  assert.match(jobTakeoff(job).items.find(i => i.material.id === 'main')!.notes.join(), /Buy octagons/); assert.doesNotMatch(jobTakeoff(job).items.find(i => i.material.id === 'dot')!.notes.join(), /Buy octagons/); assert.match(packageHtml(job, 'today'), /Buy octagons/);
  assert.throws(() => layoutSurface(floor([97, 97], { type: 'octagon-dot', others: ['dot'] }, 1000, 1000, { dot: [90, 90] }), 's'), /too small for this pattern/);
});

test('a chevron meets in straight lines, and its tile comes out of the plank it is cut from', () => {
  // A 400 x 90 plank cut at 45 degrees keeps long sides of 400 - 90 = 310, which is 219.2 across. Columns repeat every 222.2.
  const { pieces, about } = layoutSurface(floor([400, 90], { type: 'chevron', angleDeg: 45 }, 2000, 2000), 's').layers[0], whole = pieces.filter(p => !p.cut);
  assert.ok(whole.length > 30); assert.match(about!, /long sides of 310 mm/);
  for (const p of whole) {
    const b = bounds([p.whole]); near(b.x1 - b.x0, 310 / Math.SQRT2, 0.001); near(ringArea(p.whole), 310 * 90, 0.001);
    const along = p.whole.map(([x, y]) => (x + y) / Math.SQRT2), down = p.whole.map(([x, y]) => (x - y) / Math.SQRT2), size = [along, down].map(v => Math.max(...v) - Math.min(...v)).sort((x, y) => x - y);
    near(size[0], 90, 0.001); near(size[1], 400, 0.001);
    near(((b.x0 % (310 / Math.SQRT2 + 3)) + 0.001) % (310 / Math.SQRT2 + 3), 0, 0.01);
  }
  assert.throws(() => layoutSurface(floor([100, 90], { type: 'chevron', angleDeg: 45 }, 2000, 2000), 's'), /too short for a chevron/);
});

test('sizes that leave no room for one another are refused or told, with the size that would fit', () => {
  const run = (size: [number, number], pattern: Pattern, more: Record<string, [number, number]>) => layoutSurface(floor(size, pattern, 1000, 1000, more), 's').layers[0].note;
  assert.throws(() => run([197, 97], { type: 'windmill', others: ['a'] }, { a: [120, 120] }), /leave a square of 97 mm/);
  assert.match(run([197, 97], { type: 'windmill', others: ['a'] }, { a: [91, 91] })!, /is 6 mm instead of 3 mm\. A tile of 97 mm would fit/);
  assert.throws(() => run([297, 97], { type: 'four-sizes', others: ['a', 'b', 'c'] }, { a: [197, 197], b: [197, 97], c: [97, 97] }), /297 mm × 197 mm, 197 mm × 197 mm, 197 mm × 97 mm, 97 mm × 97 mm/);
  assert.equal(run([297, 197], { type: 'four-sizes', others: ['a', 'b', 'c'] }, { a: [197, 197], b: [197, 97], c: [97, 97] }), null);
});

test('planks move by another part each row, within the limits, and keep clear of the rows round them', () => {
  // Rows of 97 with 3 mm joints: 80 in 8 m. The place of a joint in a row, as a part of 1200.
  const rows = (seed: number, h = 8000, y = 0) => { const at = new Map<number, number>(); for (const p of layoutSurface(floor([1197, 97], { type: 'random-bond', least: 0.15, most: 0.33, seed }, 5000, h, {}, { origin: [0, y] }), 's').layers[0].pieces) { const [r] = p.tile.split(':').map(Number); at.set(r, ((bounds([p.whole]).x0 / 1200) % 1 + 1) % 1); } return at; };
  for (const seed of [0, 1, 2, 77]) {
    const at = rows(seed, 8000, 4000); assert.equal(at.size, 80); assert.equal(Math.min(...at.keys()), -40);
    for (const [r, x] of at) {
      if (at.has(r + 1)) { const d = apart(x, at.get(r + 1)!); assert.ok(d > 0.1499 && d < 0.3301, `row ${r} moves ${d}`); }
      if (at.has(r + 2)) assert.ok(apart(x, at.get(r + 2)!) > 0.0749, `row ${r} is in line with the one two above it`);
    }
    assert.ok(new Set([...at.values()].map(v => v.toFixed(3))).size > 60);
  }
  // A taller wall keeps the rows it had; another seed does not.
  const low = rows(1, 1000), high = rows(1, 8000); for (const [r, x] of low) near(x, high.get(r)!, 1e-9); assert.notDeepEqual([...rows(2, 1000).values()], [...low.values()]);
  const told = (most: number) => { const j = floor([1197, 97], { type: 'random-bond', least: 0.15, most, seed: 1 }, 5000, 3000); return openProblems(j, j.surfaces[0], layoutSurface(j, 's'), []).join(); };
  assert.match(told(0.5), /rows of Main move by up to 50%/); assert.doesNotMatch(told(0.33), /move by/);
  assert.throws(() => floor([1197, 97], { type: 'random-bond', least: 0.4, most: 0.3, seed: 1 }, 500, 500), /must not be more than the most/);
});

test('a job file with tile that does not go together is refused', () => {
  const at = (patch: Partial<FieldLayer>, more = {}) => () => floor([97, 97], patch.pattern ?? { type: 'grid' }, 600, 400, { small: [47, 47], long: [97, 47], ...more }, patch);
  assert.throws(at({ mix: { type: 'alternate', material: 'small' } }), /"small" is not the size of "Main"/);
  assert.throws(at({ mix: { type: 'alternate', material: 'gone' } }), /no material "gone"/);
  assert.throws(at({ mix: { type: 'alternate', material: 'grout-white' } }), /not a tile/);
  assert.throws(at({ swaps: [{ tile: '0:0', material: 'small' }] }), /not the size of any tile/);
  assert.throws(at({ swaps: [{ tile: '0:0', material: 'red' }, { tile: '0:0', material: 'blue' }] }), /used twice/);
  assert.throws(at({ mix: { type: 'scatter', shares: [{ material: 'red', percent: 70 }, { material: 'blue', percent: 40 }], seed: 1 } }), /more than 100/);
  assert.throws(at({ mix: { type: 'spaced', material: 'red', across: 1.5, up: 1, first: [0, 0] } }), /whole tiles/);
  assert.throws(at({ pattern: { type: 'pinwheel', others: ['long'] } }), /not square/);
  assert.throws(at({ pattern: { type: 'pinwheel', others: ['small', 'long'] } }), /does not take 2/);
  assert.throws(at({ pattern: { type: 'four-sizes', others: ['small'] } }), /does not take 1/);
  assert.doesNotThrow(at({ pattern: { type: 'pinwheel', others: ['small'] }, swaps: [{ tile: '0:0:small', material: 'small' }] }));
});

test('the buying list, cut list, 3D view, package and history know every tile', () => {
  const job = floor([97, 97], { type: 'pinwheel', others: ['small'] }, 2010, 1507, { small: [47, 47] }, { mix: { type: 'alternate', material: 'red' }, edgeJoint: 5 }), s = job.surfaces[0], l = job.layers[0];
  job.materials.find(m => m.id === 'small')!.price = { amount: 2, per: 'piece' };
  const layout = layoutSurface(job, 's'), used = counts(job), bought = jobTakeoff(job).items;
  assert.deepEqual(cutFrom(l), ['main', 'small', 'red']);
  for (const id of cutFrom(l)) assert.equal(bought.find(i => i.material.id === id)!.used, used[id], id);
  assert.equal(bought.find(i => i.material.id === 'small')!.cost, 2 * Math.ceil(used.small * 1.1 - 1e-6));
  const cuts = surfaceCuts(job, s, layout); assert.deepEqual(new Set(cuts.cuts.map(c => c.material.id)), new Set(['main', 'small', 'red']));
  const first = setOut(s, layout.layers[0])!; assert.ok(['main', 'red'].includes(first.first.material.id)); assert.equal(first.lowest, false);
  const { scene } = buildScene(job, false); for (const part of ['tile', 'tile/small', 'tile/red']) assert.ok((scene.getObjectByName(`s/l/${part}`) as Mesh).geometry.index!.count > 0, part);
  // On paper the main tile is white and the others are hatched, with a key that counts them.
  const html = packageHtml(job, 'today'), key = hatched(layout), all = (id: string, cut: boolean) => layout.layers[0].pieces.filter(p => p.material.id === id && p.cut === cut).length;
  assert.deepEqual(key.map(k => [k.material.id, k.style, k.whole, k.cut]), [['main', 0], ['small', 1], ['red', 2]].map(([id, style]) => [id, style, all(String(id), false), all(String(id), true)]));
  const fills = [...html.matchAll(/data-kind="(.*?)" fill="url\(#(.*?)\)"/g)];
  assert.deepEqual(fills.map(m => m[1]).sort(), ['red', 'small']); for (const m of fills) assert.ok(html.includes(`<pattern id="${m[2]}"`));
  assert.match(html, /data-key="">.*red: \d+ whole, \d+ cut/);
  assert.equal(hatched(layoutSurface(floor([97, 97], { type: 'grid' }, 600, 400), 's')).length, 0);
  assert.equal(usedBy(job, 'red').length, 1); assert.match(conflict(job, { ...job.materials.find(m => m.id === 'red')!, size: [90, 90] })!, /no longer fit each other/); assert.equal(conflict(job, { ...job.materials.find(m => m.id === 'red')!, color: '#112233' }), null);
  const plain = { ...job, layers: [{ ...l, mix: null }] };
  assert.notEqual(surfaceMark(job, s, layout), surfaceMark(plain, s, layoutSurface(plain, 's'))); // an approval sees it
  assert.match(describeChanges(plain, job).join(), /Floor, Tile: mixed in nothing → red, every other tile/);
  // Thinner tile in the same layer lies lower unless it is bedded thicker.
  job.materials.find(m => m.id === 'small')!.thickness -= 3;
  assert.match(openProblems(job, s, layoutSurface(job, 's'), []).join('\n'), /small is 3 mm thinner than Main/);
});

test('tile on sheets that is mixed is counted loose, with the reason', () => {
  const job = floor([47, 47], { type: 'hexagon' }, 1000, 1000, {}, { mix: { type: 'alternate', material: 'red' } });
  for (const m of job.materials.slice(0, 2)) m.sheet = { across: 6, up: 6, joint: 3, offset: 0 };
  const layout = layoutSurface(job, 's'), t = takeoff(job, 's')[0];
  assert.equal(layout.layers[0].sheets, undefined); assert.match(layout.layers[0].note!, /Main comes on sheets, but is laid together/);
  for (const k of t.kinds) { assert.equal(k.sheets!.whole, false); near(k.sheets!.used, k.tiles / 36); }
});

test('basketweave with dots has two long tiles for each small square, and double herringbone lays its tiles in pairs', () => {
  // Long 153 x 50 with 3 mm joints: 156 long, two of them 106 wide, so (156 - 106) / 2 = 25 is left between four pairs, for a square of 22 and its joint.
  const weave = floor([153, 50], { type: 'basketweave-dot', others: ['dot'] }, 6550, 6550, { dot: [22, 22] }), l = layoutSurface(weave, 's').layers[0], whole = l.pieces.filter(p => !p.cut);
  assert.equal(l.note, null);
  // One pair and one square for every step of (156 + 106) / 2 = 131 mm, so 50 x 50 on this floor: 5000 long tiles and 2500 squares, counted by area.
  const share = (id: string) => l.pieces.filter(p => p.material.id === id).reduce((t, p) => t + p.area, 0);
  near(share('main') / (153 * 50), 5000, 25); near(share('dot') / 22 ** 2, 2500, 25);
  // Every square is a joint away from four pairs.
  const dot = whole.find(p => p.material.id === 'dot' && bounds([p.whole]).x0 > 3000 && bounds([p.whole]).y0 > 3000)!, b = bounds([dot.whole]), grown = rect(b.x0 - 3.1, b.y0 - 3.1, 28.2, 28.2);
  assert.equal(whole.filter(p => p !== dot && area(intersect([p.shape], [{ outer: grown, holes: [] }])) > 0).length, 4);
  // Shorter tiles weave one by one: 51 x 27 with 3 mm joints leaves (54 - 30) / 2 = 12, for a square of 9 and its joint, one for every long tile.
  const single = layoutSurface(floor([51, 27], { type: 'basketweave-dot', others: ['dot'] }, 2100, 2100, { dot: [9, 9] }), 's').layers[0], sum = (id: string) => single.pieces.filter(p => p.material.id === id).reduce((t, p) => t + p.area, 0);
  assert.equal(single.note, null); near(sum('main') / (51 * 27), (2100 / 42) ** 2, 25); near(sum('dot') / 81, (2100 / 42) ** 2, 25);
  const mid = single.pieces.find(p => p.material.id === 'dot' && !p.cut && bounds([p.whole]).x0 > 1000 && bounds([p.whole]).y0 > 1000)!, m = bounds([mid.whole]);
  assert.equal(single.pieces.filter(p => p !== mid && area(intersect([p.shape], [{ outer: rect(m.x0 - 3.1, m.y0 - 3.1, 15.2, 15.2), holes: [] }])) > 0).length, 4);
  assert.throws(() => layoutSurface(floor([153, 150], { type: 'basketweave-dot', others: ['dot'] }, 600, 600, { dot: [22, 22] }), 's'), /too short for this pattern/);
  assert.throws(() => layoutSurface(floor([153, 50], { type: 'basketweave-dot', others: ['dot'] }, 600, 600, { dot: [30, 30] }), 's'), /leave a square of 22 mm/);
  assert.match(layoutSurface(floor([153, 50], { type: 'basketweave-dot', others: ['dot'] }, 600, 600, { dot: [18, 18] }), 's').layers[0].note!, /is 5 mm instead of 3 mm\. A tile of 22 mm would fit/);
  // Double: with one color for the upright ones, each has one of its own kind beside it along its whole length, and never two.
  const twice = layoutSurface(floor([197, 97], { type: 'double-herringbone' }, 2500, 2500, {}, { mix: { type: 'alternate', material: 'red' } }), 's').layers[0].pieces, inner = twice.filter(p => { const c = bounds([p.whole]); return c.x0 > 700 && c.x1 < 1800 && c.y0 > 700 && c.y1 < 1800; });
  assert.ok(inner.length > 20);
  for (const p of inner) {
    const c = bounds([p.whole]), up = c.y1 - c.y0 > c.x1 - c.x0; assert.equal(p.material.id === 'red', up);
    assert.equal(twice.filter(q => { const d = bounds([q.whole]); return up ? Math.abs(d.y0 - c.y0) < 0.1 && Math.abs(d.y1 - c.y1) < 0.1 && Math.abs(Math.abs(d.x0 - c.x0) - 100) < 0.1 : Math.abs(d.x0 - c.x0) < 0.1 && Math.abs(d.x1 - c.x1) < 0.1 && Math.abs(Math.abs(d.y0 - c.y0) - 100) < 0.1; }).length, 1);
  }
});

test('choosing a pattern finds its other tiles in the job, or makes copies to be checked', () => {
  const job = floor([97, 97], { type: 'grid' }, 1000, 1000, { small: [47, 47] }), l = job.layers[0];
  const pin = withPattern(job, l, 'pinwheel')!; assert.deepEqual(pin.layer.pattern, { type: 'pinwheel', others: ['small'] }); assert.equal(pin.added.length, 0); // (97 - 3) / 2 = 47
  const four = withPattern(job, l, 'four-sizes')!; assert.deepEqual(four.added.map(m => m.size), [[147, 97], [97, 47]]); assert.ok(four.added.every(m => !m.verified && m.price === null));
  for (const type of ['octagon-dot', 'windmill', 'four-sizes', 'courses', 'pinwheel', 'chevron', 'herringbone', 'double-herringbone', 'basketweave', 'basketweave-dot', 'running-bond', 'random-bond'] as const) for (const start of ['main', 'white-gloss-3x6', 'charcoal-matte-12x24', 'sage-gloss-2x8']) {
    const from = newJob('x', 'X', 'in'); from.surfaces = job.surfaces; from.materials.push(...job.materials.filter(m => m.id === 'main'));
    const { layer, added } = withPattern(from, { ...newField('l', 'L', 's', start), swaps: [{ tile: '0:0', material: start }] }, type)!, next = checkJob({ ...from, layers: [layer], materials: [...from.materials, ...added] });
    assert.deepEqual(layer.swaps, []);
    if (type === 'chevron' && start === 'main') { assert.throws(() => layoutSurface(next, 's'), /too short/); continue; } // a square has no ends to cut
    const laid = layoutSurface(next, 's').layers[0]; assert.equal(new Set(laid.pieces.map(p => p.material.id)).size, cutFrom(layer).length, `${type} of ${start}`);
    assert.ok(!laid.note || type === 'basketweave', `${type} of ${start}: ${laid.note}`);
    assert.ok(suggestStarts(next, layer).length >= 5);
  }
  assert.equal(withPattern({ ...job, materials: job.materials.filter(m => m.type === 'grout') }, l, 'hexagon'), null);
});

test('another main tile takes out only what no longer fits', () => {
  const job = floor([97, 97], { type: 'grid' }, 600, 400, { other: [120, 120], twin: [120, 120] }, { mix: { type: 'scatter', shares: [{ material: 'red', percent: 10 }], seed: 3 }, swaps: [{ tile: '0:0', material: 'blue' }] }), find = (id: string) => job.materials.find(m => m.id === id)!;
  assert.ok(sameFace(find('main'), find('red')) && !sameFace(find('main'), find('other')));
  const same = onlyFitting({ ...job.layers[0], material: 'blue' }, find); assert.equal(same.mix, job.layers[0].mix); assert.equal(same.swaps.length, 1);
  const next = onlyFitting({ ...job.layers[0], material: 'other', mix: { type: 'scatter', shares: [{ material: 'red', percent: 10 }, { material: 'twin', percent: 5 }], seed: 3 } }, find);
  assert.deepEqual([next.mix, next.swaps, misfit(next, find)], [{ type: 'scatter', shares: [{ material: 'twin', percent: 5 }], seed: 3 }, [], null]);
});

test('a job of the fourteenth version opens with nothing lost, and mixed tile is saved and read back', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v14.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 14); assert.ok(old.layers.some((l: any) => l.type === 'field')); assert.deepEqual(readJob(JSON.stringify(old)), addMix(old));
  const job = floor([97, 97], { type: 'octagon-dot', others: ['dot'] }, 600, 400, { dot: [30, 30] }, { mix: { type: 'spaced', material: 'red', across: 2, up: 3, first: [-1, 1] }, swaps: [{ tile: '-1:0:dot', material: 'dot' }] });
  assert.deepEqual(readJob(writeJob(job)), job);
});

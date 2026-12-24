// Borders: a band that follows an outline, turns its corners and holds whole repeats.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Mesh } from 'three';
import { borderStones, readBorders, type BorderDesign } from '../src/core/borderDesign.ts';
import { inlayProblems, narrowPieces, suitability } from '../src/core/checks.ts';
import { area, bounds, intersect, offset, poly, rect, rotate, subtract, type Point, type Poly, type Ring } from '../src/core/geometry.ts';
import { designSize, stretchDesign } from '../src/core/inlayDesign.ts';
import { addSettingFields } from './upgrade.ts';
import { cutFrom, readJob, SCHEMA_VERSION, writeJob, type BorderLayer, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface, type Piece } from '../src/core/layout.ts';
import { conflict, usedBy } from '../src/core/library.ts';
import { newBorder, newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { jobTakeoff, takeoff } from '../src/core/takeoff.ts';
import { buildScene } from '../src/view/scene.ts';
import { entryway } from '../samples/entryway.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
const IN = 25.4, text = readFileSync(new URL('../../inlay/borders/borders.json', import.meta.url), 'utf8'), drawn = readBorders(text);
const design = (id: string) => drawn.find(d => d.id === id)!;
const at = (corners: Point[]): Ring => corners.map(([x, y]) => [x * IN, y * IN]);
const L_SHAPE = at([[0, 0], [100, 0], [100, 60], [70, 60], [70, 90], [0, 90]]);

type BorderJob = Job & { layers: [FieldLayer, BorderLayer] };
/** A floor of 12 in tiles with a border on top. */
function floor(of: BorderDesign | null, more: Partial<BorderLayer> = {}, outline: Ring = rect(0, 0, 100 * IN, 60 * IN)): BorderJob {
  const job = newJob('t', 'T', 'in');
  job.surfaces = [{ ...newSurface('s', 'Floor', 'floor', 1, 1), outline }];
  const { layer, materials } = newBorder('b', 'Border', 's', of ?? job.materials[0], job.materials, 'grout-grey');
  job.materials.push(...materials);
  job.layers = [{ ...newField('f', 'Field', 's', 'sand-matte-12x12', 'grout-grey'), pattern: { type: 'grid' }, edgeJoint: 0 }, { ...layer, edgeJoint: 0, ...more }];
  return job as BorderJob;
}
const laid = (job: Job) => layoutSurface(job, 's').layers[1];
const total = (p: { area: number }[]) => p.reduce((s, x) => s + x.area, 0);
const lap = (a: Piece[], b: Piece[]) => area(intersect(a.map(p => p.shape), b.map(p => p.shape)));
/** Pieces must lie in the area and must not overlap. Grown by nothing: neighbors are a joint apart. */
function sound(pieces: Piece[], room: Poly[]) {
  for (const p of pieces) assert.ok(area(subtract([p.shape], offset(room, 0.1))) < 0.5, `${p.tile} is outside its area`);
  near(area(intersect(pieces.map(p => p.shape), room)), total(pieces), total(pieces) * 1e-4, 'overlap');
}

test('a row of tile round a floor has the sizes worked out by hand', () => {
  // 3 x 6 in tile, 1/8 in joints, 4 in from the wall of a 100 x 60 in floor. The band is 92 x 52 in outside, with 3 in blocks.
  const { pieces, plan } = laid(floor(null)), side = (n: number) => pieces.filter(p => p.tile.startsWith(`side ${n}:`));
  assert.equal(pieces.filter(p => p.tile.startsWith('corner')).length, 4);
  for (const p of pieces.filter(p => p.tile.startsWith('corner'))) near(p.area, 9 * IN * IN, 0.1);
  // Between the blocks and their joints: 92 - 2 x 3 1/8 = 85 3/4 in. 14 tiles and 13 joints take 84 + 1 5/8 = 85 5/8 in, so
  // centred on a joint all are whole, with 1/16 in to spare at each end. Centred on a tile, both ends would be cut.
  const widths = side(1).map(p => { const b = bounds([p.shape.outer]); return (b.x1 - b.x0) / IN; }).sort((a, b) => a - b);
  assert.equal(widths.length, 14);
  widths.forEach(w => near(w, 6, 0.001));
  // The short sides have 52 - 6 1/4 = 45 3/4 in: 7 tiles and 6 joints take 42 3/4, leaving 1 1/2 in each end, less a joint: 1 3/8.
  // Centred on a joint, 6 tiles take 36 5/8, leaving 4 9/16 less a joint: 4 7/16 in. The longer end pieces win.
  const short = side(2).map(p => { const b = bounds([p.shape.outer]); return (b.y1 - b.y0) / IN; }).sort((a, b) => a - b);
  [4.4375, 4.4375, 6, 6, 6, 6, 6, 6].forEach((w, i) => near(short[i], w, 0.001));
  assert.equal(short.length, 8);
  // Both ends of a side are the same, and so are opposite sides.
  assert.equal(side(1).length, side(3).length); near(total(side(2)), total(side(4)), 0.1);
  assert.equal(plan!.skewed, 0);
});

test('whole repeats fit between matching corners, whatever the length of the side', () => {
  for (const outline of [rect(0, 0, 100 * IN, 60 * IN), rect(0, 0, 97.3 * IN, 71.9 * IN), L_SHAPE]) for (const d of drawn) {
    const job = floor(d, {}, outline), { pieces, plan, room } = laid(job), w = job.layers[1].width, [long] = designSize(d.repeat).map(n => n * IN);
    sound(pieces, room);
    assert.equal(plan!.blocks.length, plan!.sides.length);
    plan!.sides.forEach((s, i) => {
      assert.ok(Number.isInteger(s.repeats) && s.repeats >= 1);
      near(s.repeats * long * s.stretch, s.end - s.start, 1e-6);
      assert.ok(Math.abs(s.repeats - (s.end - s.start) / long) < 0.5 + 1e-6, 'the nearest whole number');
      // Every repeat of a side is the same set of pieces, moved along by one repeat.
      const set = (r: number) => pieces.filter(p => p.tile.startsWith(`side ${i + 1} repeat ${r + 1} `)), first = set(0);
      assert.ok(first.length > 1);
      for (let r = 1; r < s.repeats; r++) {
        const [dx, dy] = rotate([r * long * s.stretch, 0], s.deg);
        set(r).forEach((p, k) => { assert.equal(p.material, first[k].material); near(p.shape.outer[0][0], first[k].shape.outer[0][0] + dx, 1e-6); near(p.shape.outer[0][1], first[k].shape.outer[0][1] + dy, 1e-6); });
      }
    });
    // Corners that turn the same way are the same block, turned.
    const block = (n: number) => pieces.filter(p => p.tile.startsWith(`corner ${n + 1} `)).map(p => p.shape.outer.map(q => rotate([q[0] - plan!.blocks[n].at[0], q[1] - plan!.blocks[n].at[1]], -plan!.blocks[n].deg)));
    const outward = plan!.blocks.flatMap((b, n) => b.inward ? [] : [n]);
    for (const n of outward.slice(1)) block(n).forEach((r, k) => r.forEach((p, j) => { near(p[0], block(outward[0])[k][j][0], 1e-6); near(p[1], block(outward[0])[k][j][1], 1e-6); }));
    near(area([plan!.band]), 2 * w * (bounds([plan!.band.outer]).x1 - bounds([plan!.band.outer]).x0 + bounds([plan!.band.outer]).y1 - bounds([plan!.band.outer]).y0) - 4 * w * w, 1);
  }
});

test('lines run on through every repeat and round every corner', () => {
  // Just before and after each cut, the same stones lie at the same distances from the outer edge.
  for (const d of drawn) {
    const job = floor(d, {}, L_SHAPE), { pieces, plan } = laid(job), w = job.layers[1].width;
    const stonesAt = (from: Point, deg: number, u: number) => {
      const strip = rect(u - 0.02, 0, 0.04, w).map(p => { const [x, y] = rotate(p, deg); return [from[0] + x, from[1] + y] as Point; });
      return new Map(cutFrom(job.layers[1]).map(id => [id, area(intersect(pieces.filter(p => p.material.id === id).map(p => p.shape), [poly(strip)])) / 0.04]));
    };
    const same = (a: Map<string, number>, b: Map<string, number>, what: string) => { for (const [id, n] of a) near(n, b.get(id)!, 1.2, `${d.id}, ${what}, ${id}:`); };
    plan!.sides.forEach((s, i) => {
      const step = (s.end - s.start) / s.repeats;
      for (let r = 0; r <= s.repeats; r++) same(stonesAt(s.from, s.deg, s.start + r * step - 1), stonesAt(s.from, s.deg, s.start + r * step + 1), `side ${i + 1} cut ${r}`);
    });
  }
});

test('a drawing is stretched by moving its parts apart, not by squashing them', () => {
  const d = design('flower-vine').repeat, s = stretchDesign(d, 1.1), flower = (x: typeof d) => x.parts.find(p => p.t === 'flower')!;
  assert.deepEqual(designSize(s), [designSize(d)[0] * 1.1, designSize(d)[1]]);
  assert.equal(flower(s).r, flower(d).r); near(flower(s).c[0], flower(d).c[0] * 1.1, 1e-9);
  const leaf = (x: typeof d) => { const l = x.parts.find(p => p.t === 'leaf')!; return Math.hypot(l.e[0] - l.b[0], l.e[1] - l.b[1]); };
  near(leaf(s), leaf(d), 1e-9);
  assert.equal(stretchDesign(d, 1), d);
});

test('the borders supplied can be cut: nothing too narrow, and no line lost', () => {
  for (const d of drawn) {
    const job = floor(d, {}, L_SHAPE), layout = layoutSurface(job, 's'), own = new Set(layout.layers[1].pieces);
    assert.deepEqual(narrowPieces(job, layout).filter(p => own.has(p)).map(p => p.tile), [], d.id);
    assert.deepEqual(inlayProblems(layout), []);
    assert.equal(layout.layers[1].fixes!.dropped, 0);
    assert.deepEqual([...new Set(layout.layers[1].pieces.map(p => p.material.id))].sort(), [...cutFrom(job.layers[1])].sort(), 'every stone is seen');
  }
});

test('corners that are not square are cut on the diagonal, and the user is told', () => {
  const skew = at([[0, 0], [100, 0], [100, 62], [0, 60]]);
  for (const d of [null, design('lozenge')]) {
    const { pieces, plan, note, room } = laid(floor(d, {}, skew));
    assert.equal(plan!.skewed, 2); assert.equal(plan!.blocks.length, 2);
    assert.match(note!, /2 corners are not square/);
    sound(pieces, room);
  }
  // The diagonal joint is as wide as the others: the band, less its joints.
  const job = floor(null, { fill: { type: 'tile', material: 'white-gloss-3x6', across: false, offset: 0, corner: null } }), { pieces, plan, room } = laid(job), w = 3 * IN, j = IN / 8;
  assert.equal(plan!.blocks.length, 0); sound(pieces, room);
  const joints = plan!.sides.reduce((n, _, i) => n + pieces.filter(p => p.tile.startsWith(`side ${i + 1}:`)).length - 1, 0);
  near(total(pieces), area([plan!.band]) - joints * w * j - 4 * w * Math.SQRT2 * j, 5); // points are rounded to a micron
});

test('field tile stops one joint away on both sides, and an opening cuts through', () => {
  const job = floor(design('two-lines'));
  job.surfaces[0].openings = [newOpening('post', 'Post', 'obstacle', 40 * IN, 2 * IN, 6 * IN, 9 * IN)];
  const { layers: [field, border] } = layoutSurface(job, 's');
  assert.equal(lap(field.pieces, border.pieces), 0);
  const apart = offset(border.room, job.layers[0].joint - 0.01);
  assert.ok(area(intersect(field.pieces.map(p => p.shape), apart)) < 1);
  assert.ok(field.pieces.some(p => bounds([p.shape.outer]).y1 < 4 * IN) && field.pieces.some(p => bounds([p.shape.outer]).y0 > 7 * IN), 'tile inside and outside the band');
  assert.ok(area(intersect(border.pieces.map(p => p.shape), [poly(job.surfaces[0].openings[0].outline)])) < 0.01);
  sound(border.pieces, border.room);
});

test('a band that does not fit is refused in words', () => {
  assert.throws(() => laid(floor(null, { width: 27 * IN })), /Border: the band is too wide/);
  assert.throws(() => laid(floor(null, { inset: 40 * IN })), /too wide, or too far in/);
  // A jog shorter than the band is wide leaves no room for the blocks.
  assert.throws(() => laid(floor(null, {}, at([[0, 0], [100, 0], [100, 60], [70, 60], [70, 62], [0, 62]]))), /too wide/);
  const { note } = laid(floor(design('flower-vine'), { inset: 0 }, rect(0, 0, 30 * IN, 100 * IN)));
  assert.match(note!, /shortened a lot: side 1 by 25%, side 3 by 25%/); // 18 in between the corners is one and a half repeats, so two of 9 in
});

test('tiles, corner tiles and stone are counted for the buying list', () => {
  const job = floor(null, { fill: { type: 'tile', material: 'white-gloss-3x6', across: false, offset: 0, corner: 'charcoal-matte-12x24' } });
  const [, b] = takeoff(job, 's'), count = (id: string) => b.kinds.find(k => k.material.id === id)!;
  assert.deepEqual([count('charcoal-matte-12x24').tiles, count('charcoal-matte-12x24').order], [4, 5]); // 4 and 10%
  assert.equal(b.tiles, count('white-gloss-3x6').tiles + 4);
  assert.equal(jobTakeoff(job).items.find(i => i.material.id === 'charcoal-matte-12x24')!.used, 4);
  const vine = floor(design('flower-vine')), [, v] = takeoff(vine, 's');
  assert.equal(v.tiles, 0);
  near(v.stones.reduce((s, x) => s + x.area, 0), v.tileArea, 0.01);
  assert.equal(jobTakeoff(vine).items.filter(i => i.unit === 'stone').length, borderStones(design('flower-vine')).size);
});

test('a border is saved and read back, checked, and drawn in 3D', () => {
  const job = floor(design('greek-key')), copy = readJob(writeJob(job)), border = copy.layers[1] as BorderLayer;
  assert.deepEqual(copy, job);
  const broken = (change: (l: any) => void) => () => { const j = JSON.parse(writeJob(job)); change(j.layers[1]); readJob(JSON.stringify(j)); };
  assert.throws(broken(l => l.fill.stones.pop()), /needs one material/);
  assert.throws(broken(l => l.fill.design.corner.canvas.rect = [4, 5]), /must be a square 4.25 in wide/);
  assert.throws(broken(l => l.fill.design.corner.stones.N = 'verde'), /two different stones/);
  assert.throws(broken(l => l.joint = 20), /at most 10/);
  const stone = job.materials.find(m => m.id === cutFrom(border)[0])!;
  assert.deepEqual(usedBy(job, stone.id).map(l => l.id), ['b']);
  assert.match(conflict(job, { ...stone, shape: 'hexagon' })!, /cuts its border from this/);
  assert.ok(suitability(job, 's').some(s => s.material === stone));
  const { scene, failed } = buildScene(job);
  assert.deepEqual(failed, []);
  for (const id of cutFrom(border)) assert.ok((scene.getObjectByName(`s/b/tile/${id}`) as Mesh).geometry.index!.count > 0);
  // An ordinary design can be a border too, and a round one cannot.
  const batch = readFileSync(new URL('../../inlay/designs/batch-002/candidates.json', import.meta.url), 'utf8');
  assert.ok(readBorders(batch).some(d => d.id === 'runner-pearl' && d.corner === null));
  assert.throws(() => readBorders(JSON.stringify({ id: 'x', canvas: { circle: 3 }, ground: 'W', stones: { W: 'crema' }, parts: [] })), /round/);
});

test('a job saved by version 5 still opens', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v5.json', import.meta.url), 'utf8')), job = readJob(JSON.stringify(old));
  assert.equal(job.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(job, addSettingFields({ ...old, rules: { ...old.rules, cutGap: 6.35, cutMargin: 12.7 } }));
});

test('the entryway sample is up to date, with whole repeats, matching corners and a medallion', () => {
  const job = entryway(), written = writeJob(job);
  assert.equal(readFileSync(new URL('../samples/entryway.json', import.meta.url), 'utf8'), written, 'run: node samples/entryway.ts');
  const layout = layoutSurface(job, 'entry-floor'), [field, border, medallion] = layout.layers;
  assert.deepEqual(border.plan!.sides.map(s => s.repeats), [10, 5, 3, 3, 6, 8]);
  assert.ok(border.plan!.sides.every(s => Math.abs(s.stretch - 1) < 0.1));
  assert.equal(border.plan!.blocks.filter(b => b.inward).length, 1);
  assert.deepEqual([lap(field.pieces, border.pieces), lap(field.pieces, medallion.pieces), lap(border.pieces, medallion.pieces)], [0, 0, 0]);
  assert.deepEqual(layout.layers.map(l => l.note), [null, null, null]);
  assert.deepEqual(buildScene(job).failed, []);
  assert.equal(jobTakeoff(job).failed.length, 0);
});

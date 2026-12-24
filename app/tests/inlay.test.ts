// Inlay layers: the inlay project's own engine and designs, laid inside field tile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import type { BufferGeometry, Mesh } from 'three';
import { engineModule, target } from '../tools/build-inlay-engine.ts';
import { addSettingFields } from './upgrade.ts';
import { cutFrom, readJob, writeJob, type InlayLayer, type Job } from '../src/core/job.ts';
import { area, bounds, intersect, offset, poly, ringArea, sides, smallestRect, subtract, type Point } from '../src/core/geometry.ts';
import { inlayProblems, narrowPieces, suitability } from '../src/core/checks.ts';
import { placeInlay } from '../src/core/inlay.ts';
import { readDesigns, scaleDesign, type InlayDesign } from '../src/core/inlayDesign.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { conflict, usedBy } from '../src/core/library.ts';
import { newField, newInlay, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { jobTakeoff, takeoff } from '../src/core/takeoff.ts';
import { buildScene } from '../src/view/scene.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
const batch = (n: number) => readFileSync(new URL(`../../inlay/designs/batch-00${n}/candidates.json`, import.meta.url), 'utf8');
const design = (n: number, id: string) => readDesigns(batch(n)).find(d => d.id === id)!;
const IN = 25.4, SQIN = IN * IN;

const own = createRequire(import.meta.url)('../../inlay/tools/load.js');
/** 8 x 6 in of crema with a 2 in square of nero whose middle is 2 in right of and 1 in above the centre (y runs down in a design). */
const simple: InlayDesign = { id: 'square', canvas: { rect: [8, 6] }, ground: 'W', stones: { W: 'crema', N: 'nero' }, parts: [{ t: 'shape', p: [[1, -2], [3, -2], [3, 0], [1, 0]], s: 'N' }] };
/** A 60 x 40 in floor of 4 in tiles with 1/8 in joints, and an inlay in the middle. */
function floor(d: InlayDesign, more: Partial<InlayLayer> = {}): Job & { layers: [Job['layers'][number], InlayLayer] } {
  const job = newJob('t', 'T', 'in');
  job.surfaces = [newSurface('s', 'Floor', 'floor', 60 * IN, 40 * IN)];
  const { layer, materials } = newInlay('art', 'Art', 's', d, [30 * IN, 20 * IN], [60 * IN, 40 * IN], job.materials, 'grout-grey');
  job.materials.push(...materials);
  job.materials.find(m => m.id === 'sand-matte-12x12')!.size = [4 * IN, 4 * IN];
  job.layers = [{ ...newField('f', 'Field', 's'), material: 'sand-matte-12x12', pattern: { type: 'grid' }, edgeJoint: 0 }, { ...layer, ...more }];
  return job as ReturnType<typeof floor>;
}
const inlayOf = (job: Job) => layoutSurface(job, 's').layers[1];
const total = (list: { area: number }[]) => list.reduce((s, p) => s + p.area, 0);

test('the app uses the inlay project’s engine as it is now', () => {
  assert.equal(readFileSync(target, 'utf8'), engineModule(), 'run: node tools/build-inlay-engine.ts');
  // The same pieces, point for point, as the inlay project's own tools make.
  const d = design(1, 'zellige-stars');
  const theirs = own.compose(JSON.parse(batch(1)).find((x: any) => x.id === d.id), .25, 12).pieces;
  const ours = placeInlay({ ...floor(d).layers[1], scale: 1, center: [0, 0] }).pieces;
  assert.ok(ours.length > 10);
  assert.deepEqual(ours.map(p => [p.id, p.code, p.thin]), theirs.map((p: any) => [p.id, p.s, p.fragile]));
  ours.forEach((p, i) => [p.shape.outer, ...p.shape.holes].forEach((r, k) => r.forEach(([x, y], n) => {
    const q = theirs[i].ps[k][n];
    near(x, q.X * 0.0254, 1e-9); near(y, -q.Y * 0.0254, 1e-9);
  })));
});

test('every design of every batch is read, and none is changed by saving it in a job', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7]) {
    const designs = readDesigns(batch(n)), raw = JSON.parse(batch(n));
    assert.equal(designs.length, raw.length);
    designs.forEach((d, i) => { const { batch, order, ...rest } = raw[i]; assert.deepEqual(d, rest); });
  }
  const job = floor(design(6, 'b6-five-sage-corner')), text = writeJob(job);
  assert.deepEqual(readJob(text), job);
});

test('a square inlay has the sizes and place worked out by hand', () => {
  const job = floor(simple), { pieces, room } = inlayOf(job), byStone = (id: string) => pieces.filter(p => p.material.id === id);
  const [square] = byStone('stone-nero'), b = bounds([square.shape.outer]), half = IN / 64;
  assert.equal(byStone('stone-nero').length, 1);
  // Middle at (30 + 2, 20 + 1) in; 2 in less half a 1/32 in joint on each side. The corners are rounded, so only the box is exact.
  for (const [got, want] of [[b.x0, 31 * IN + half], [b.x1, 33 * IN - half], [b.y0, 20 * IN + half], [b.y1, 22 * IN - half]]) near(got, want, 0.06);
  // The rest is crema: 48 - 4 sq in, less half a joint around both outlines (28 + 8 in of them).
  near(total(byStone('stone-crema')) / SQIN, 48 - 4 - (28 + 8) / 64, 0.05);
  near(area(room) / SQIN, (8 - 1 / 32) * (6 - 1 / 32), 0.001);
});

test('field tile is cut around an inlay, one field joint away, and nothing overlaps', () => {
  assert.ok('circle' in design(1, 'lotus-mandala').canvas);
  for (const [d, rotationDeg] of [[simple, 0], [simple, 30], [design(1, 'zellige-stars'), 12], [design(1, 'lotus-mandala'), 7]] as [InlayDesign, number][]) {
    const job = floor(d, { rotationDeg }), [field, art] = layoutSurface(job, 's').layers;
    const tiles = field.pieces.map(p => p.shape), joint = IN / 8;
    assert.ok(field.pieces.some(p => p.cut) && art.pieces.every(p => !p.cut), d.id);
    // Nothing of the field within the joint, less a hair; and it comes right up to it.
    near(area(intersect(tiles, offset(art.room, joint - 0.02))), 0, 0.01, d.id);
    assert.ok(area(intersect(tiles, offset(art.room, joint + 1))) > 50, `${d.id}: the field stops too early`);
    near(area(art.pieces.flatMap(p => subtract([p.shape], offset(art.room, 0.05)))), 0, 0.01, `${d.id}: pieces outside`);
    // Pieces and joints of both layers make up the whole floor.
    near(area(field.grouted) + area(art.grouted), 60 * 40 * SQIN, 20, d.id);
  }
});

test('scaling changes the drawing but not the shop rules', () => {
  const big = inlayOf(floor(simple, { scale: 2 })).pieces.find(p => p.material.id === 'stone-nero')!, b = bounds([big.shape.outer]);
  near(b.x1 - b.x0, (4 - 1 / 32) * IN, 0.06);
  near((b.x0 + b.x1) / 2, 34 * IN, 0.05);
  // Pieces stay under 12 in, so a 16 x 12 in drawing needs a seam.
  assert.ok(inlayOf(floor(simple, { scale: 2 })).pieces.length > inlayOf(floor(simple)).pieces.length);
  // Every kind of part grows by the same amount: drawn twice as big with ribbons twice as wide, each shape, before the
  // shop rules, has four times the area. The engine smooths outlines by up to 0.006 in whatever the size, which trims
  // small shapes a little more, so the difference may be no more than that along the outlines.
  for (const d of [...['zellige-stars', 'lotus-mandala', 'monstera', 'deco-fan', 'nautilus', 'sunflower', 'koi-pond', 'rose'].map(id => design(1, id)), design(6, 'b6-five-sage-corner')]) {
    const measure = (k: number) => {
      const sum = new Map<string, { area: number; rim: number }>();
      for (const p of own.compose(scaleDesign(d, k), k / 4, 12 * k).raw) {
        const s = sum.get(p.s) ?? { area: 0, rim: 0 };
        for (const r of p.ps) r.forEach((q: any, i: number) => { const o = r[(i + 1) % r.length]; s.rim += Math.hypot(o.X - q.X, o.Y - q.Y) / 1000; });
        sum.set(p.s, { area: s.area + own.area(p), rim: s.rim });
      }
      return sum;
    };
    const one = measure(1), two = measure(2);
    for (const [code, { area: a, rim }] of one) near(two.get(code)!.area / 4, a, rim * 0.006, `${d.id} ${code}`);
  }
  assert.deepEqual(scaleDesign({ ...simple, parts: [{ t: 'rib', p: [[1, 90], { sp: [[2, 45], 3, 270] }], w: [1, 2], s: 'N', polar: 1 }] }, 2).parts,
    [{ t: 'rib', p: [[2, 90], { sp: [[4, 45], 6, 270] }], w: [2, 4], s: 'N', polar: 1 }]);
});

test('an inlay over a drain is cut around it and reported, and one over the edge is trimmed', () => {
  const job = floor(simple, { edgeJoint: 0 });
  job.surfaces[0].openings = [newOpening('d', 'Drain', 'drain', 31.9 * IN, 20.9 * IN, 5 * IN, 0.2 * IN)];
  const { pieces } = inlayOf(job), drain = [poly(job.surfaces[0].openings[0].outline)];
  near(area(intersect(pieces.map(p => p.shape), drain)), 0, 0.01);
  const narrow = () => { const l = layoutSurface(job, 's'), found = narrowPieces(job, l); return l.layers[1].pieces.filter(p => found.includes(p)).length; };
  assert.deepEqual([pieces.every(p => p.cut), narrow()], [true, 0]); // the drain runs through both, and leaves them wide enough
  // Moved so that only 1/8 in is left between the drain and the square's edge.
  job.surfaces[0].openings = [newOpening('d', 'Drain', 'drain', 31.14 * IN, 20 * IN, 5 * IN, 5 * IN)];
  assert.equal(narrow(), 1);
  const half = floor(simple, { center: [0, 20 * IN], edgeJoint: 5 }), kept = inlayOf(half).pieces;
  assert.ok(kept.every(p => bounds([p.shape.outer]).x0 >= 4.99));
  near(area(inlayOf(half).room), (4 * IN - IN / 64 - 5) * (6 - 1 / 32) * IN, 0.1);
});

test('the smallest rectangle around a piece is found at any angle', () => {
  for (const deg of [0, 17, 45, 90, 133]) {
    const a = deg * Math.PI / 180, turn = ([x, y]: Point): Point => [x * Math.cos(a) - y * Math.sin(a) + 40, x * Math.sin(a) + y * Math.cos(a)];
    const r = smallestRect(([[0, 0], [100, 0], [100, 30], [60, 12], [0, 30]] as Point[]).map(turn)), [long, short] = sides(r);
    near(long, 100, 1e-6); near(short, 30, 1e-6); near(ringArea(r), 3000, 1e-4);
    near(Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]), 100, 1e-6, 'starts along the long side');
  }
});

test('stone is bought in whole tiles, and grout fills the joints', () => {
  const job = floor(simple), nero = job.materials.find(m => m.id === 'stone-nero')!, before = takeoff(job, 's')[1];
  assert.deepEqual([before.tiles, before.order, before.stones.length], [0, 0, 2]);
  // Joints: (8 x 6 less half a joint all round) less the pieces, about 8 in of joint 1/32 in wide, 3/8 in deep, and any seams.
  const joints = area(inlayOf(job).room) - total(inlayOf(job).pieces);
  near(before.groutCm3, joints * 0.375 * IN / 1000, 1e-6);
  near(joints / SQIN, 8 / 32, 0.06);
  // One piece of 1 31/32 in square, so one whole tile of 12 x 12 in: a square foot at 90.
  nero.price = { amount: 90, per: 'sqft' };
  let line = jobTakeoff(job).items.find(i => i.material === nero)!;
  assert.deepEqual([line.unit, line.need, line.cost, line.packs], ['stone', 1, 90, null]);
  near(line.used / SQIN, 3.876, 0.03);
  nero.price = { amount: 9, per: 'piece' };
  assert.equal(jobTakeoff(job).items.find(i => i.material === nero)!.cost, 9);
  // A box of three is paid for in full, by the box, by the piece and by area. One tile is 92903 mm2, so it takes three packs of 40000.
  const cost = (per: 'pack' | 'piece' | 'sqft', pieces: number | null, area: number | null) => { nero.price = { amount: 9, per }; nero.pack = { ...nero.pack, pieces, area }; line = jobTakeoff(job).items.find(i => i.material === nero)!; return [line.packs, line.cost]; };
  assert.deepEqual([cost('pack', 3, null), cost('piece', 3, null), cost('sqft', 3, null)], [[1, 9], [1, 27], [1, 27]]);
  assert.deepEqual(cost('pack', null, 40000), [3, 27]);
  // The same stone also used as field tile gets a second line, counted in tiles.
  job.materials.push({ ...nero, id: 'x' });
  (job.layers[0] as any).material = 'stone-nero';
  assert.deepEqual(jobTakeoff(job).items.filter(i => i.material.id === 'stone-nero').map(i => i.unit), ['tiles', 'stone']);
});

test('stone that is too small, of mixed thickness or unsuitable is reported', () => {
  const job = floor(simple), crema = job.materials.find(m => m.id === 'stone-crema')!, problems = () => inlayProblems(layoutSurface(job, 's')).join(' ');
  assert.equal(problems(), '');
  crema.size = [7.9 * IN, 7.9 * IN]; // the ground is 7 31/32 in long
  assert.match(problems(), /1 piece does not fit in one tile of Crema Marfil/);
  crema.size = [6 * IN, 8 * IN];
  crema.thickness = 20;
  assert.match(problems(), /^Art: its stones are not all the same thickness/);
  crema.floors = 'no';
  assert.ok(suitability(job, 's').some(s => s.unsuitable && s.material === crema));
  assert.match(conflict(job, { ...crema, shape: 'hexagon' })!, /rectangular tile/);
  assert.equal(usedBy(job, 'stone-crema').length, 1);
});

test('a damaged or oversized design is refused with the reason', () => {
  const broken = (change: (l: any) => void) => () => { const j = JSON.parse(writeJob(floor(simple))); change(j.layers[1]); readJob(JSON.stringify(j)); };
  assert.throws(broken(l => { l.design.parts[0].colour = 1; }), /layers\[1\]\.design\.parts\[0\]\.colour: is not a known field/);
  assert.throws(broken(l => { l.design.parts[0].t = 'star'; }), /parts\[0\]\.t: must be one of/);
  assert.throws(broken(l => { l.design.parts[0].s = 'Q'; }), /no stone is given for "Q"/);
  assert.throws(broken(l => { l.stones.pop(); }), /stone "N" needs one material/);
  assert.throws(broken(l => { l.stones[0].material = 'white-hex-2'; }), /not a rectangular tile/);
  assert.throws(broken(l => { l.stones[0].material = 'grout-grey'; }), /is a grout/);
  const many = { t: 'radial', n: 720, items: [{ t: 'radial', n: 720, items: simple.parts }] };
  assert.throws(broken(l => { l.design.parts = [many]; }), /more than the 20000/);
  assert.throws(() => layoutSurface(floor(simple, { scale: 50 * 1.5 }), 's'), /too big for the inlay engine/);
  assert.throws(() => readDesigns('{"kind":"tile-job"}'), /no inlay designs/);
});

test('a mural of 20 x 15 ft is cut in one go, whole, with no piece over the limit', () => {
  // Bigger than the 120 in corner to corner that the engine once stopped at. A flat ground of 240 x 180 in with a 60 x 60 in square, which
  // is cut out of it. Halving 240 five times and 180 four times leaves pieces of 7.5 x 11.25 in, 32 across and 16 up: 512 of them.
  const job = floor(simple, { scale: 30, center: [120 * IN, 90 * IN], edgeJoint: 0 });
  job.surfaces = [newSurface('s', 'Wall', 'wall', 240 * IN, 180 * IN)];
  const plain = { ...simple, parts: [{ t: 'shape', p: [[1, -2], [3, -2], [3, 0], [1, 0]], s: 'W', merge: 1 }] } as InlayDesign, flat = floor(plain, { scale: 30, center: [120 * IN, 90 * IN], edgeJoint: 0 });
  flat.surfaces = job.surfaces;
  for (const j of [job, flat]) {
    const { pieces } = inlayOf(j), size = pieces.map(p => bounds([p.shape.outer])).map(b => [(b.x1 - b.x0) / IN, (b.y1 - b.y0) / IN]);
    assert.ok(size.every(([w, h]) => w <= 12 && h <= 12 && w > 0.25 && h > 0.25));
    // Every piece loses half a joint of 1/32 in on each side, which the engine rounds to 1/1000 in. Nothing else is missing, and nothing is there twice.
    const round = pieces.reduce((s, p) => s + p.shape.outer.reduce((n, [x, y], i) => { const [u, v] = p.shape.outer[(i + 1) % p.shape.outer.length]; return n + Math.hypot(u - x, v - y); }, 0), 0);
    near(total(pieces), 240 * 180 * IN * IN - round * IN / 64, round * 0.0005 * IN);
    assert.ok(!pieces.some(p => p.weak || p.thin));
    if (j === flat) assert.equal(pieces.length, 512);
  }
  const dark = inlayOf(job).pieces.filter(p => p.material.name.includes('Nero')), b = bounds(dark.map(p => p.shape.outer));
  near(b.x1 - b.x0, (60 - 1 / 32) * IN, 0.1); near(b.y1 - b.y0, (60 - 1 / 32) * IN, 0.1);
});

test('in 3D each stone is one mesh with exactly the drawn pieces', () => {
  const job = floor(simple), { scene, failed } = buildScene(job), art = inlayOf(job);
  assert.deepEqual(failed, []);
  for (const id of cutFrom(job.layers[1])) {
    const g = (scene.getObjectByName(`s/art/tile/${id}`) as Mesh<BufferGeometry>).geometry, p = g.getAttribute('position');
    g.computeBoundingBox();
    const b = bounds(art.pieces.filter(x => x.material.id === id).map(x => x.shape.outer)), { min, max } = g.boundingBox!;
    [[min.x, b.x0], [max.x, b.x1], [min.y, b.y0], [max.y, b.y1], [min.z, 0.125 * IN], [max.z, 0.5 * IN]].forEach(([m, mm]) => near(m * 1000, mm, 0.01, id));
    assert.ok(p.count > 20);
  }
});

test('flush grout is drawn below every tile face, so it does not show through', () => {
  const job = floor(simple, { groutRecess: 0 });
  job.materials.find(m => m.id === 'stone-crema')!.thickness = 8; // the thinner of the two
  const g = (buildScene(job).scene.getObjectByName('s/art/grout') as Mesh<BufferGeometry>).geometry;
  g.computeBoundingBox();
  const top = g.boundingBox!.max.z * 1000 - job.layers[1].bed; // above the mortar
  assert.ok(top < 7.9 && top > 7.5, String(top));
});

test('a job saved by the fourth version opens with nothing lost', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v4.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 4);
  assert.deepEqual(readJob(JSON.stringify(old)), addSettingFields({ ...old, rules: { ...old.rules, cutGap: 6.35, cutMargin: 12.7 } }));
});

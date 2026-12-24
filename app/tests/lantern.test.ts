// Field tile of lanterns, triangles, and stars with crosses. Sizes are worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { area, bounds, crossesItself, intersect, poly, ringArea, signedArea, type Point, type Ring } from '../src/core/geometry.ts';
import { narrowPieces, suggestStarts } from '../src/core/checks.ts';
import { withPattern } from '../src/core/companions.ts';
import { checkJob, readJob, writeJob, type FieldLayer, type Job, type Material, type Pattern } from '../src/core/job.ts';
import { cutToArea, layoutSurface, type Piece } from '../src/core/layout.ts';
import { conflict, editMaterial } from '../src/core/library.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { jobTakeoff, takeoff } from '../src/core/takeoff.ts';
import { faceArea, faceRing, faceWords, laid, shapeFor } from '../src/core/tileShape.ts';
import { packageHtml } from '../src/install/package.ts';
import { setOut } from '../src/install/setout.ts';
import { surfaceCuts } from '../src/make/cutlist.ts';
import { buildScene } from '../src/view/scene.ts';
import { addOnHand } from './upgrade.ts';

const near = (a: number, b: number, off = 0.01, what = '') => assert.ok(Math.abs(a - b) <= off, `${what} ${a} is not ${b}`);
type FieldJob = Job & { layers: FieldLayer[] };
const LANTERN: Pattern = { type: 'lantern' }, TRIANGLE: Pattern = { type: 'triangle' }, STARS: Pattern = { type: 'star-cross', others: ['other'] }, EVEN: [number, number] = [100, 50 * Math.sqrt(3)];
const ALL: [Pattern, [number, number]][] = [[LANTERN, [100, 120]], [LANTERN, [150, 150]], [TRIANGLE, EVEN], [TRIANGLE, [100, 50]], [STARS, [100, 100]]];
/** A wall with 3 mm joints. `red` is the same tile in another color, `other` what goes between. */
function wall(pattern: Pattern, size: [number, number], w: number, h: number, patch: Partial<FieldLayer> = {}): FieldJob {
  const job = newJob('t', 'T', 'mm') as FieldJob, base: Material = { ...job.materials.find(m => m.id === 'sand-matte-12x12')!, id: 'main', name: 'Main', size, shape: shapeFor(pattern.type), point: 0 };
  job.materials = [base, { ...base, id: 'red', name: 'Red', color: '#aa3322' }, { ...base, id: 'other', name: 'Other', color: '#2233aa', shape: shapeFor(pattern.type, 1) }, ...job.materials.filter(m => m.type === 'grout')];
  job.surfaces = [newSurface('s', 'Wall', 'wall', w, h)];
  job.layers = [{ ...newField('l', 'Tile', 's', 'main'), pattern, joint: 3, edgeJoint: 0, ...patch }];
  return checkJob(job) as FieldJob;
}
const laidOn = (job: Job) => layoutSurface(job, 's').layers[0];
const middle = (p: Piece): Point => { const b = bounds([p.whole]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
const between = (a: Ring, b: Ring) => Math.min(...[[a, b], [b, a]].flatMap(([p, q]) => p.flatMap(([x, y]) => q.map(([x0, y0], i) => {
  const [x1, y1] = q[(i + 1) % q.length], dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
}))));

test('each face has the size entered and the area worked out by hand', () => {
  const face = (pattern: Pattern, size: [number, number]) => wall(pattern, size, 500, 500).materials;
  const [lantern] = face(LANTERN, [100, 120]), [triangle] = face(TRIANGLE, EVEN), [star, , cross] = face(STARS, [100, 100]);
  near(faceArea(lantern), 6000); // each side swings out as much as in, so it is as large as a diamond
  near(faceArea(triangle), 2500 * Math.sqrt(3)); near(faceArea(triangle, 3), Math.sqrt(3) / 4 * (100 + 3 * Math.sqrt(3)) ** 2); // the base grows by the joint times root 3
  // A star is a square of 50 x root 2 and the four corners of another: 8 triangles of 50 by 38.268 at 22.5 degrees. A cross is what is left of a square of 100.
  near(faceArea(star), 20000 * (2 - Math.SQRT2) / 2, 0.01); near(faceArea(star) + faceArea(cross), 10000); near(faceArea(star, 3) + faceArea(cross, 3), (100 + 3 * Math.SQRT2) ** 2);
  for (const m of [lantern, triangle, star, cross]) for (const joint of [0, 1.5, 3, 6]) {
    const { ring, cell } = laid(m.shape as 'star', m.size, 0, joint), b = bounds([ring]);
    near(b.x1 - b.x0, m.size[0], 1e-6, m.shape); near(b.y1 - b.y0, m.size[1], 1e-6, m.shape);
    for (const r of [ring, cell]) { assert.ok(signedArea(r) > 0, m.shape); assert.equal(crossesItself(r), false, m.shape); }
    assert.ok(area(intersect([poly(ring)], [poly(cell)])) > ringArea(ring) - 0.5, `${m.shape} inside its cell`);
  }
  assert.deepEqual([lantern, triangle, star, cross].map(m => faceWords(m, n => String(Math.round(n)))), ['100 × 120 lantern', '100 × 87 triangle', '100 star', '100 cross']);
});

test('the cells of each pattern fill the plane, and neighbors are one joint apart all along', () => {
  for (const [pattern, size] of ALL) for (const rotationDeg of [0, 17]) {
    const job = wall(pattern, size, 1200, 900, { rotationDeg, origin: [211, 97] }), room = [poly(job.surfaces[0].outline)], cells = cutToArea(job.layers[0], job.materials[0], room, true, job).pieces;
    near(cells.reduce((t, p) => t + p.area, 0), 1200 * 900, 20, pattern.type);
    for (const c of cells.slice(0, 60)) for (const d of cells) if (c !== d) assert.ok(area(intersect([c.shape], [d.shape])) < 0.5, `${pattern.type}: ${c.tile} over ${d.tile}`);
  }
  for (const [pattern, size] of ALL) for (const id of pattern === STARS ? ['main', 'other'] : ['main']) {
    const { pieces } = laidOn(wall(pattern, size, 1500, 1500)), one = pieces.filter(p => !p.cut && p.material.id === id).reduce((a, p) => { const d = (q: Piece) => Math.hypot(middle(q)[0] - 750, middle(q)[1] - 750); return d(p) < d(a) ? p : a; });
    const gaps = pieces.filter(p => p !== one).map(p => between(p.whole, one.whole)).filter(d => d < 3.02);
    assert.ok(Math.min(...gaps) > 2.95, `${pattern.type}: ${Math.min(...gaps)}`); assert.equal(gaps.length, pattern === TRIANGLE ? 3 : 4, `${pattern.type} ${id}`);
  }
});

test('tiles are counted by the space each takes', () => {
  for (const [pattern, size] of ALL) {
    const job = wall(pattern, size, 6000, 5000), { pieces } = laidOn(job), find = (id: string) => job.materials.find(m => m.id === id)!, ids: string[] = pattern === STARS ? ['main', 'other'] : ['main'];
    const each = ids.reduce((t, id) => t + faceArea(find(id), 3), 0); // one of each
    for (const id of ids) { const own = pieces.filter(p => p.material.id === id), whole = own.find(p => !p.cut)!.area; near(own.reduce((t, p) => t + p.area, 0) / whole, 30e6 / each, 30e6 / each * 0.005, `${pattern.type} ${id}`); }
    const kinds = takeoff(job, 's')[0].kinds; assert.deepEqual(kinds.map(k => k.material.id).sort(), ids);
    for (const k of kinds) assert.equal(k.tiles, new Set(pieces.filter(p => p.material === k.material).map(p => p.tile)).size);
    if (pattern === STARS || pattern === LANTERN) assert.match(jobTakeoff(job).items[0].notes.join(' '), /lay a few of the real ones out dry/);
  }
});

test('triangles that point down can be another color, and so can every other row of lanterns', () => {
  const down = laidOn(wall(TRIANGLE, EVEN, 1000, 1000, { mix: { type: 'alternate', material: 'red' } })).pieces.filter(p => !p.cut);
  for (const p of down) { const [, y] = middle(p), below = p.whole.filter(q => q[1] < y).length; assert.equal(p.material.id, below === 2 ? 'main' : 'red'); }
  const rows = laidOn(wall(LANTERN, [100, 120], 1000, 1000, { mix: { type: 'alternate', material: 'red' } })).pieces.filter(p => !p.cut);
  assert.equal(new Set(rows.filter(p => p.material.id === 'red').map(p => Math.round(middle(p)[1]))).size, new Set(rows.map(p => Math.round(middle(p)[1]))).size - new Set(rows.filter(p => p.material.id === 'main').map(p => Math.round(middle(p)[1]))).size);
  assert.throws(() => wall(STARS, [100, 100], 500, 500, { mix: { type: 'alternate', material: 'other' } }), /cannot take its place/);
});

test('cuts lie on their own tile, and one number covers all that can be turned into each other', () => {
  for (const [pattern, size] of ALL) for (const rotationDeg of [0, 30]) {
    const job = wall(pattern, size, 1130, 870, { rotationDeg, origin: [565, 400] }), layout = layoutSurface(job, 's'), { cuts, whole } = surfaceCuts(job, job.surfaces[0], layout), { pieces } = layout.layers[0];
    assert.equal(cuts.reduce((n, c) => n + c.pieces.length, 0) + [...whole.values()][0], pieces.length);
    for (const c of cuts) {
      const b = bounds([c.tile]); near(b.x1, size[0], 0.01, pattern.type); near(b.y1, size[1], 0.01, pattern.type); // upright, a triangle on its base
      assert.ok(area(intersect([c.shape], [poly(c.tile)])) > area([c.shape]) - 0.5, 'inside its tile');
      for (const p of c.pieces) near(p.area, area([c.shape]), 0.01 * p.area + 60, `${pattern.type} ${c.label}`);
    }
  }
  // Triangles cut down their middle at both sides of the wall: a left half that points up is a right half that points down, turned, but never its mirror image.
  const k = 1 + 1.5 / (100 / 2 / Math.sqrt(3)), job = wall(TRIANGLE, EVEN, 1000 * k, 6 * EVEN[1] * k, { origin: [-50, 1.5] }), { cuts } = surfaceCuts(job, job.surfaces[0], layoutSurface(job, 's'));
  const half = cuts.filter(c => Math.abs(area([c.shape]) - ringArea(faceRing(job.materials[0])) / 2) < 1); assert.deepEqual(half.map(c => [c.pieces.length, c.kind]), [[6, 'straight'], [6, 'straight']]);
  for (const c of half) assert.equal(c.pieces.filter(p => p.tile.endsWith(':down')).length, 3);
  // A star cut down its middle is the same half on the left as on the right.
  const pitch = 100 + 3 * Math.SQRT2, stars = wall(STARS, [100, 100], 8 * pitch, 5 * pitch, { origin: [0, pitch / 2] }), all = surfaceCuts(stars, stars.surfaces[0], layoutSurface(stars, 's')).cuts, halves = all.filter(c => c.material.id === 'main');
  assert.equal(halves.length, 1); assert.equal(halves[0].pieces.length, 10); 
  // Half a point is left at both ends of its cut, 14.6 mm wide where it starts: too narrow for a limit of 25 mm, but not for one of 14.
  const red = (minPiece: number) => { const job = { ...stars, rules: { ...stars.rules, minPiece } }; return narrowPieces(job, layoutSurface(job, 's')).filter(p => p.material.id === 'main').length; };
  assert.deepEqual([red(25), red(14)], [10, 0]);
});

test('the installer starts a triangle at its corner and the others at their middle', () => {
  for (const [pattern, size] of ALL) {
    const job = wall(pattern, size, 1800, 1500, { origin: [900, 750] }), s = setOut(job.surfaces[0], laidOn(job))!, html = packageHtml(job, 'today');
    assert.ok(!s.first.cut); assert.equal(s.first.material.id, 'main'); assert.ok(s.lines.every(l => l));
    if (pattern.type === 'triangle') { assert.equal(s.lowerLeft, true); assert.ok(s.first.whole.every(q => q[1] >= s.at![1] - 0.01)); assert.match(html, /outlined in red first, with its lower left corner where the lines cross/); }
    else { assert.deepEqual(s.at!.map(n => +n.toFixed(3)), middle(s.first).map(n => +n.toFixed(3))); assert.match(html, /outlined in red first, with its middle where the lines cross/); }
    // However it is centered, as much is left on the left as on the right.
    for (const start of suggestStarts(job, job.layers[0]).filter(x => x.name !== 'where it is now')) {
      const { pieces } = laidOn({ ...job, layers: [{ ...job.layers[0], origin: start.origin }] }), side = (left: boolean) => pieces.filter(p => left === middle(p)[0] < 900 && Math.abs(middle(p)[0] - 900) > 1).length;
      assert.equal(side(true), side(false), `${pattern.type}, ${start.name}`);
    }
    assert.ok(buildScene(job).scene.children.length > 0);
  }
});

test('choosing a shape makes the tile it needs, and a real one is found again', () => {
  for (const type of ['lantern', 'triangle', 'star-cross'] as const) for (const start of ['white-gloss-3x6', 'white-hex-2']) for (const units of ['in', 'mm'] as const) {
    const job = newJob('x', 'X', units); job.surfaces = [newSurface('s', 'Wall', 'wall', 3000, 2400)];
    const { layer, added } = withPattern(job, newField('l', 'L', 's', start), type)!, next = checkJob({ ...job, layers: [layer], materials: [...job.materials, ...added] }), two = type === 'star-cross';
    assert.deepEqual(added.map(m => m.shape), two ? ['star', 'cross'] : [type]); assert.ok(added.every(m => !m.verified && m.price === null)); assert.equal(new Set(added.map(m => m.color)).size, added.length);
    for (const m of added) assert.match(m.name, new RegExp(`^[A-Z][a-z]+ [a-z]+ [^a-z]+${two ? '' : '× [^a-z]+'}${units} ${m.shape}$`), m.name);
    assert.deepEqual(readJob(writeJob(next)), next); assert.ok(laidOn(next).pieces.length > 100);
    assert.equal(withPattern(next, layer, type)!.added.length, 0);
    const back = withPattern(next, layer, 'grid')!; assert.equal(next.materials.find(m => m.id === back.layer.material)!.shape, 'rectangle');
  }
});

test('tiles that cannot make the pattern are refused, in words', () => {
  const job = wall(STARS, [100, 100], 900, 900), [star, , cross] = job.materials, swap = (m: Material, patch: Partial<Material>) => () => checkJob({ ...job, materials: job.materials.map(x => x === m ? { ...m, ...patch } : x) });
  assert.throws(swap(cross, { shape: 'star' }), /"Other" does not fit the star cross pattern/); assert.throws(swap(cross, { size: [95, 95] }), /not the same size from point to point/); assert.doesNotThrow(swap(cross, { size: [100.8, 100.8] }));
  assert.throws(swap(star, { size: [100, 90] }), /a star has one size/); assert.throws(() => checkJob({ ...job, layers: [{ ...job.layers[0], pattern: { type: 'star-cross', others: [] } }] }), /others/);
  assert.equal(conflict(job, { ...cross, color: '#112233' }), null); assert.match(conflict(job, editMaterial(cross, { shape: 'star' }))!, /lays this in a star-cross pattern|lays this in a star cross pattern/);
  assert.deepEqual(editMaterial({ ...star, shape: 'rectangle', size: [150, 75] }, { shape: 'cross' }).size, [150, 150]);
});

test('a job of the nineteenth version opens with nothing lost', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v19.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 19); assert.deepEqual(readJob(JSON.stringify(old)), addOnHand(old));
});

test('a job of the twentieth version opens with nothing lost, also what is on hand', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v20.json', import.meta.url), 'utf8')); old.onHand = [{ material: old.materials[0].id, count: 3 }];
  assert.equal(old.schemaVersion, 20); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: 22 });
});

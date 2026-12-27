// Field tile that is not a rectangle: pickets, diamonds, cubes of three diamonds, fish scales, and flowers of hexagons. Sizes are worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { area, bounds, intersect, poly, ringArea, rotate, type Point, type Ring } from '../src/core/geometry.ts';
import { narrowPieces, suggestStarts } from '../src/core/checks.ts';
import { describeChanges } from '../src/core/changes.ts';
import { withPattern } from '../src/core/companions.ts';
import { checkJob, cutFrom, readJob, writeJob, type FieldLayer, type Job, type Material, type Pattern } from '../src/core/job.ts';
import { layoutSurface, type Piece } from '../src/core/layout.ts';
import { conflict, editMaterial, materialNotes } from '../src/core/library.ts';
import { onlyFitting } from '../src/core/mix.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { takeoff } from '../src/core/takeoff.ts';
import { faceArea, faceRing, faceWords, isDiamond, shapeFor } from '../src/core/tileShape.ts';
import { packageHtml } from '../src/install/package.ts';
import { setOut } from '../src/install/setout.ts';
import { unlabelled } from '../src/install/sheet.ts';
import { surfaceCuts } from '../src/make/cutlist.ts';
import { buildScene } from '../src/view/scene.ts';
import { addPoint } from './upgrade.ts';

const near = (a: number, b: number, off = 0.01, what = '') => assert.ok(Math.abs(a - b) <= off, `${what} ${a} is not ${b}`);
type FieldJob = Job & { layers: FieldLayer[] };
/** A wall of one shape of tile with 3 mm joints, and the same tile in red and blue. */
function wall(pattern: Pattern, size: [number, number], w: number, h: number, patch: Partial<FieldLayer> = {}, point = 0): FieldJob {
  const job = newJob('t', 'T', 'mm') as FieldJob, base: Material = { ...job.materials.find(m => m.id === 'sand-matte-12x12')!, id: 'main', name: 'Main', size, shape: shapeFor(pattern.type), point };
  job.materials = [base, { ...base, id: 'red', name: 'Red', color: '#aa3322' }, { ...base, id: 'blue', name: 'Blue', color: '#2233aa' }, ...job.materials.filter(m => m.type === 'grout')];
  job.surfaces = [newSurface('s', 'Wall', 'wall', w, h)];
  job.layers = [{ ...newField('l', 'Tile', 's', 'main'), pattern, joint: 3, edgeJoint: 0, ...patch }];
  return checkJob(job) as FieldJob;
}
const CUBES: Pattern = { type: 'cubes', others: ['red', 'blue'] }, LONG = 100 * Math.sqrt(3);
const laidOn = (job: Job) => layoutSurface(job, 's').layers[0];
const middle = (p: Piece): Point => { const b = bounds([p.whole]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
/** The least distance between the sides of two outlines that do not touch. */
const between = (a: Ring, b: Ring) => Math.min(...[[a, b], [b, a]].flatMap(([p, q]) => p.flatMap(([x, y]) => q.map(([x0, y0], i) => {
  const [x1, y1] = q[(i + 1) % q.length], dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
}))));

test('the face of each shape has the area worked out by hand', () => {
  const face = (pattern: Pattern, size: [number, number], point = 0) => wall(pattern, size, 500, 500, {}, point).materials[0];
  const picket = face({ type: 'picket' }, [100, 300], 50), diamond = face({ type: 'diamond' }, [100, 160]), scale = face({ type: 'fish-scale' }, [100, 100]);
  near(faceArea(picket), 200 * 100 + 2 * (100 * 50 / 2)); near(faceArea(diamond), 100 * 160 / 2);
  near(faceArea(scale), 5000, 0.01); // the round on top is as large as what the hollows take from a rectangle of 100 x 50
  // With joints of 3: the picket's points move out by 1.5 x root 2, and its rows are 252.743 apart.
  near(faceArea(picket, 3), 103 * (2 * (150 + 1.5 * Math.SQRT2) - 51.5)); near(faceArea(scale, 3), 103 * 103 / 2);
  for (const m of [picket, diamond, scale]) near(ringArea(faceRing(m)), faceArea(m));
  assert.deepEqual([picket, diamond, scale].map(m => faceWords(m, n => String(n))), ['100 × 300 picket', '100 × 160 diamond', '100 fish scale']);
});

test('neighbors of every shape are one joint apart, no closer and no further', () => {
  for (const [pattern, size, point, sides] of [[{ type: 'picket' }, [100, 300], 50, 6], [{ type: 'diamond' }, [100, 160], 0, 4], [CUBES, [100, LONG], 0, 4], [{ type: 'fish-scale' }, [100, 100], 0, 4]] as [Pattern, [number, number], number, number][]) { // scales side by side meet only at the corner where two joints cross
    const { pieces } = laidOn(wall(pattern, size, 1500, 1500, {}, point)), whole = pieces.filter(p => !p.cut), one = whole.reduce((a, p) => { const d = (q: Piece) => Math.hypot(middle(q)[0] - 750, middle(q)[1] - 750); return d(p) < d(a) ? p : a; });
    const gaps = pieces.filter(p => p !== one).map(p => between(p.whole, one.whole)).filter(d => d < 3.02);
    assert.ok(Math.min(...gaps) > 2.98, `${pattern.type}: ${Math.min(...gaps)}`); assert.equal(gaps.length, sides, pattern.type);
  }
});

test('tiles are counted by the space each takes with its joints', () => {
  // On 6 x 5 m the cut tiles at the edges add about half a tile for each one along them; whole tiles and cut areas together must come to the wall.
  for (const [pattern, size, point, each] of [[{ type: 'picket' }, [100, 300], 50, 26032.5], [{ type: 'diamond' }, [100, LONG], 0, (100 + 6 / Math.sqrt(3)) ** 2 * Math.sqrt(3) / 2], [{ type: 'fish-scale' }, [100, 100], 0, 5304.5]] as [Pattern, [number, number], number, number][]) {
    const job = wall(pattern, size, 6000, 5000, {}, point), { pieces } = laidOn(job), face = pieces.find(p => !p.cut)!.area;
    assert.ok(face <= faceArea(job.materials[0]) + 0.01 && face > faceArea(job.materials[0]) * 0.96, pattern.type); // the hollows of a scale make room for the joint
    near(faceArea(job.materials[0], 3), each, 0.1, pattern.type);
    near(pieces.reduce((t, p) => t + p.area, 0) / face, 30e6 / each, 30e6 / each * 0.004, pattern.type);
    assert.equal(takeoff(job, 's')[0].kinds[0].tiles, new Set(pieces.map(p => p.tile)).size);
  }
});

test('cubes show the three tiles on the same side of every cube', () => {
  const { pieces } = laidOn(wall(CUBES, [100, LONG], 3000, 3000)), count = Map.groupBy(pieces, p => p.material.id);
  for (const id of ['main', 'red', 'blue']) near(count.get(id)!.length / pieces.length, 1 / 3, 0.02);
  // In each whole cube the main tile lies level on top, red stands lower left and blue lower right.
  let cubes = 0;
  for (const own of Map.groupBy(pieces.filter(p => !p.cut), p => p.tile.replace(/:\d$/, '')).values()) if (own.length === 3) {
    const [top, left, right] = ['main', 'red', 'blue'].map(id => own.find(p => p.material.id === id)!), b = bounds([top.whole]);
    near(b.x1 - b.x0, LONG, 0.01); near(b.y1 - b.y0, 100, 0.01); cubes++;
    assert.ok(middle(left)[0] < middle(top)[0] && middle(right)[0] > middle(top)[0] && middle(left)[1] < middle(top)[1]); near(middle(left)[1], middle(right)[1]);
  }
  assert.ok(cubes > 200, String(cubes));
  // A diamond sold as 4 x 7 in is a little longer than true: it is taken, and said. A slim one makes no cube.
  assert.match(laidOn(wall(CUBES, [101.6, 177.8], 900, 900)).about!, /1\.8 mm longer/);
  assert.throws(() => wall(CUBES, [100, 200], 900, 900), /does not make a cube/);
});

test('flowers of hexagons: six petals round each middle, the entered number of tiles apart', () => {
  for (const apart of [3, 4, 6]) for (const middleOf of [null, 'blue']) {
    const { pieces } = laidOn(wall({ type: 'hexagon' }, [47, 47], 3000, 3000, { origin: [1500, 1500], mix: { type: 'flowers', material: 'red', middle: middleOf, apart } })), red = pieces.filter(p => p.material.id === 'red');
    // One flower in every apart x apart tiles.
    near(red.length / pieces.length, 6 / apart ** 2, 0.02);
    const start = pieces.find(p => p.tile === '0:0')!; near(middle(start)[0], 1500); assert.equal(start.material.id, middleOf ?? 'main');
    if (!middleOf) continue;
    const blue = pieces.filter(p => p.material.id === 'blue').map(middle), d = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    near(blue.length / pieces.length, 1 / apart ** 2, 0.01);
    for (const c of blue.filter(([x, y]) => x > 100 && y > 100 && x < 2900 && y < 2900)) {
      assert.equal(red.filter(p => Math.abs(d(middle(p), c) - 50) < 0.1).length, 6);
      near(Math.min(...blue.filter(o => o !== c).map(o => d(o, c))), 50 * apart, 0.1);
    }
  }
  const job = wall({ type: 'hexagon' }, [47, 47], 900, 900, { mix: { type: 'flowers', material: 'red', middle: 'blue', apart: 4 } }), find = (id: string) => job.materials.find(m => m.id === id)!;
  assert.deepEqual(readJob(writeJob(job)), job); assert.equal(takeoff(job, 's')[0].kinds.length, 3);
  assert.equal(onlyFitting({ ...job.layers[0], pattern: { type: 'picket' } }, find).mix, null);
  assert.throws(() => checkJob({ ...job, layers: [{ ...job.layers[0], mix: { type: 'flowers', material: 'red', middle: null, apart: 3.5 } }] }), /whole tiles/);
  assert.match(describeChanges({ ...job, layers: [{ ...job.layers[0], mix: null }] }, job).join(), /flowers of Red round Blue, 4 tiles apart/);
});

test('cut tiles are listed upright on their own tile, and a mirrored cut of a scale has another number', () => {
  for (const [pattern, size, point, box] of [[{ type: 'picket' }, [100, 300], 50, [100, 300]], [{ type: 'diamond' }, [100, 160], 0, [100, 160]], [CUBES, [100, LONG], 0, [100, LONG]], [{ type: 'fish-scale' }, [100, 100], 0, null]] as [Pattern, [number, number], number, [number, number] | null][]) for (const rotationDeg of [0, 30]) {
    const job = wall(pattern, size, 1130, 870, { rotationDeg, origin: [565, 400] }, point), layout = layoutSurface(job, 's'), { cuts, whole } = surfaceCuts(job, job.surfaces[0], layout), { pieces } = layout.layers[0];
    assert.equal(cuts.reduce((n, c) => n + c.pieces.length, 0) + [...whole.values()][0], pieces.length);
    for (const c of cuts) {
      const b = bounds([c.tile]); if (box) { near(b.x1, box[0], 0.01, pattern.type); near(b.y1, box[1], 0.01, pattern.type); }
      assert.ok(area(intersect([c.shape], [poly(c.tile)])) > area([c.shape]) - 0.5, 'inside its tile');
      // Put back on the wall in one of the ways its tile can lie, it covers the place of every piece it stands for.
      for (const p of c.pieces) {
        const home: Point = [b.x1 / 2, b.y1 / 2], ways = Array.from({ length: 72 }, (_, k) => { const put = (r: Ring): Ring => { const t = r.map(q => rotate(q, k * 5, home)), mid = (x: Ring) => { const m = bounds([x]); return [(m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2]; }, [tx, ty] = mid(c.tile.map(q => rotate(q, k * 5, home))), [wx, wy] = mid(p.whole); return t.map(([x, y]) => [x - tx + wx, y - ty + wy]); }; return area(intersect([poly(put(c.shape.outer))], [p.shape])); });
        near(Math.max(...ways), p.area, 0.004 * p.area + 60, `${pattern.type} ${c.label}`);
      }
    }
  }
  // 412 wide with a scale in the middle: whole scales at 206, 103 and 309, and half ones on both edges that mirror each other.
  const job = wall({ type: 'fish-scale' }, [100, 100], 412, 900, { origin: [206, 450] }), { cuts } = surfaceCuts(job, job.surfaces[0], layoutSurface(job, 's'));
  const halves = cuts.filter(c => c.pieces.length > 4 && c.size[0] < 50); assert.equal(halves.length, 2); near(halves[0].size[0], halves[1].size[0], 0.01); assert.equal(halves[0].pieces.length, halves[1].pieces.length);
  // One straight cut is called that, whatever hollows the scale has itself, and its curves are not listed as sides. A corner taken out is still a notch.
  assert.ok(halves.every(c => c.kind === 'straight' && unlabelled(c).length === 0));
  const box = { ...job, surfaces: [{ ...job.surfaces[0], openings: [newOpening('o', 'O', 'outlet', 206, 450, 70, 115)] }] }; assert.ok(surfaceCuts(box, box.surfaces[0], layoutSurface(box, 's')).cuts.some(c => c.kind === 'notch'));
});

test('the sharp points a tile comes with are not called narrow cuts, but a small tip is', () => {
  // Diamonds of 100 x 160 in a wall that cuts them across the middle: halves are fine with a limit of 25.
  const at = (h: number) => { const job = wall({ type: 'diamond' }, [100, 160], 1000, h, { origin: [500, 0] }), layout = layoutSurface(job, 's'); return { cut: layout.layers[0].pieces.filter(p => p.cut && p.whole.every(([x]) => x > 0 && x < 1000)), narrow: narrowPieces(job, layout) }; };
  const step = 160 * (1 + 1.5 * Math.hypot(100, 160) / 2 / 4000) / 2, half = at(4 * step);
  assert.ok(half.cut.length > 10); assert.equal(half.cut.filter(p => half.narrow.includes(p)).length, 0);
  // Scales cut in half down the middle keep half of their point. That is how every wall of scales ends, so it is not flagged; the low domes at the bottom are.
  const scales = wall({ type: 'fish-scale' }, [100, 100], 1030, 1010, { origin: [515, 505], edgeJoint: 3 }), of = layoutSurface(scales, 's'), red = narrowPieces(scales, of), sides = of.layers[0].pieces.filter(p => p.cut && p.whole.every(([, y]) => y > 0 && y < 1010));
  assert.ok(sides.length > 10); assert.equal(sides.filter(p => red.includes(p)).length, 0);
  // 6 mm higher than the lowest points of the next row, only their tips are left.
  const tips = at(4 * step + 6 - 80 + step), small = tips.cut.filter(p => p.area < 100); assert.ok(small.length > 5); assert.ok(small.every(p => tips.narrow.includes(p)));
});

test('a wall of fans can be laid without a cut that is called narrow, and a leg beside an outlet still is one', () => {
  const fans = (h: number, up: number, more?: (j: FieldJob) => void) => { const job = wall({ type: 'fish-scale' }, [76.2, 76.2], 1581, h, { origin: [38.1, up] }); job.materials[0].pack = { ...job.materials[0].pack, kind: 'sheet' }; more?.(job); return narrowPieces(job, layoutSurface(job, 's')); };
  // Whatever the height of the wall, some start leaves at most the two corners at each end: the rest is cut straight across, and thick enough in the middle.
  for (const h of [2413, 2438.4, 2451, 2464]) assert.ok(Math.min(...Array.from({ length: 13 }, (_, k) => fans(h, 1200 + k * 6).length)) <= 4, `${h}: ${Array.from({ length: 13 }, (_, k) => fans(h, 1200 + k * 6).length)}`);
  const beside = fans(2438.4, 1206, j => { j.surfaces[0].openings = [newOpening('o', 'Outlet', 'outlet', 700, 1000, 72, 115)]; }), without = fans(2438.4, 1206);
  assert.ok(beside.length > without.length, `${beside.length} against ${without.length}`);
});

test('shapes are laid from their middle, and the installer is told so', () => {
  for (const [pattern, size, point] of [[{ type: 'picket' }, [100, 300], 50], [{ type: 'diamond' }, [100, 160], 0], [CUBES, [100, LONG], 0], [{ type: 'fish-scale' }, [100, 100], 0]] as [Pattern, [number, number], number][]) {
    const job = wall(pattern, size, 1800, 1500, { origin: [900, 750] }, point), s = setOut(job.surfaces[0], laidOn(job))!;
    assert.ok(!s.first.cut); assert.deepEqual(s.at!.map(n => +n.toFixed(3)), middle(s.first).map(n => +n.toFixed(3))); assert.ok(s.lines.every(l => l));
    const html = packageHtml(job, 'today'); assert.match(html, /outlined in red first, with its middle where the lines cross/);
    const starts = suggestStarts(job, job.layers[0]); assert.equal(starts.length, 3); assert.ok(starts.some(x => x.origin[0] === 900 && x.origin[1] === 750));
    // On a joint instead of a tile, the middle of the wall is a mirror line too: as much is left on the left as on the right.
    const joint = starts.find(x => x.name.startsWith('joint'))!, tried = laidOn({ ...job, layers: [{ ...job.layers[0], origin: joint.origin }] }).pieces;
    const side = (left: boolean) => tried.filter(p => left === middle(p)[0] < 900 && Math.abs(middle(p)[0] - 900) > 1).length; assert.equal(side(true), side(false), pattern.type);
    assert.ok(buildScene(job).scene.children.length > 0);
  }
});

test('choosing a shape makes the tile it needs, and going back finds a rectangle again', () => {
  for (const type of ['picket', 'diamond', 'cubes', 'fish-scale', 'hexagon'] as const) for (const start of ['white-gloss-3x6', 'charcoal-matte-12x24', 'white-hex-2']) for (const units of ['in', 'mm'] as const) {
    const job = newJob('x', 'X', units); job.surfaces = [newSurface('s', 'Wall', 'wall', 3000, 2400)];
    const { layer, added } = withPattern(job, newField('l', 'L', 's', start), type)!, next = checkJob({ ...job, layers: [layer], materials: [...job.materials, ...added] }), laid = laidOn(next);
    assert.equal(added.length, type === 'hexagon' ? 0 : type === 'cubes' ? 3 : 1); assert.ok(added.every(m => !m.verified && m.price === null)); assert.equal(laid.note, null);
    assert.equal(new Set(laid.pieces.map(p => p.material.color)).size, type === 'cubes' ? 3 : 1); assert.equal(cutFrom(layer).length, type === 'cubes' ? 3 : 1);
    if (type !== 'hexagon') assert.match(added[0].name, new RegExp(`${units} ${type === 'cubes' ? 'diamond' : type.replace('-', ' ')}$`), added[0].name);
    if (type === 'cubes') assert.ok(added.every(m => !/diamond.*diamond/.test(m.name)));
    if (type === 'diamond') { const more = withPattern(next, layer, 'picket')!.added[0].name; assert.match(more, /^[A-Z][a-z]+ [a-z]+ [≈\d/ .]+ × [≈\d/ .]+ (in|mm) picket$/); }
    const again = withPattern(next, layer, type)!; assert.equal(again.added.length, 0); // what was made is used
    const back = withPattern(next, layer, 'grid')!; assert.equal(next.materials.find(m => m.id === back.layer.material)!.shape, 'rectangle');
  }
});

test('entries for a shape are kept possible, and a change that breaks a layer is refused', () => {
  const tile = { ...newJob('t', 'T', 'mm').materials.find(m => m.id === 'white-gloss-3x6')!, size: [150, 75] as [number, number], sheet: { across: 4, up: 4, joint: 3, offset: 0 } };
  const picket = editMaterial(tile, { shape: 'picket' }); assert.deepEqual([picket.size, picket.point, picket.sheet], [[75, 150], 37.5, null]);
  assert.ok(editMaterial(picket, { size: [75, 60] }).point < 30); assert.equal(editMaterial(picket, { shape: 'diamond' }).point, 0); assert.deepEqual(editMaterial(tile, { shape: 'fish-scale' }).size, [150, 150]);
  const job = wall({ type: 'picket' }, [100, 300], 900, 900, {}, 50), [main] = job.materials, broken = (patch: Partial<Material>) => () => checkJob({ ...job, materials: job.materials.map(m => m === main ? { ...m, ...patch } : m) });
  assert.throws(broken({ point: 0 }), /two points/); assert.throws(broken({ point: 150 }), /two points/); assert.throws(() => checkJob({ ...job, materials: job.materials.map(m => m.id === 'red' ? { ...m, shape: 'rectangle' } : m) }), /only a picket/); assert.throws(() => checkJob({ ...job, materials: job.materials.map(m => m.id === 'red' ? { ...m, shape: 'fish-scale', point: 0 } : m) }), /has one size/); assert.throws(broken({ shape: 'diamond', point: 0 }), /does not fit the picket pattern/);
  assert.match(conflict(job, editMaterial(main, { shape: 'diamond' }))!, /lays this in a picket pattern/);
  // Forty pickets of 25,000 mm² make 1 m². A box said to cover twice that is asked about.
  const box = (m2: number) => materialNotes({ ...main, source: 'Data sheet', pack: { kind: 'box', pieces: 40, area: m2 * 1e6, litres: null } }, 'mm').length;
  assert.deepEqual([box(1.05), box(2)], [0, 1]);
  assert.ok(isDiamond([[0, 0], [2, 1], [4, 0], [2, -1]]) && !isDiamond([[0, 0], [1, 1], [0, 2], [-1, 1]]) && !isDiamond([[0, 0], [3, 0], [3, 1], [0, 1]]));
});

test('a job of the seventeenth version opens with nothing lost', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v17.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 17); assert.ok(old.materials.length > 5); assert.deepEqual(readJob(JSON.stringify(old)), addPoint(old));
});

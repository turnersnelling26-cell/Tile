// Tiles formed from wet clay: how much larger they are made, printed cutters, slabs for a machine, and their place in the job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { area, bounds, intersect, poly, rect, ringArea, smallestRect, type Point, type Poly, type Ring } from '../src/core/geometry.ts';
import { CLAY_TOOLING, readJob, writeJob, type Job, type Material } from '../src/core/job.ts';
import type { Piece } from '../src/core/layout.ts';
import { starterMaterials } from '../src/core/starter.ts';
import { bitMisses, clayCsv, clayFiles, clayPlan, clayTiles, cutter, growth, plates, sheetPage, slabDxf, type ClayTile } from '../src/make/clay.ts';
import { flat, openEdges, stl, upright, volume, type Mesh } from '../src/make/mesh.ts';
import { cutPlan, nest, type Numbered } from '../src/make/nest.ts';
import { strokes } from '../src/make/strokes.ts';
import { crc32, zip } from '../src/make/zip.ts';
import { mural } from '../samples/mural-wall.ts';
import { addClay } from './upgrade.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
/** 100 mm of wet clay was 88 mm along and 90 mm across after firing. */
const fired: Material['clay'] = { mark: 100, along: 88, across: 90 };
const glaze = (more: Partial<Material> = {}): Material => ({ ...starterMaterials()[0], id: 'glaze', name: 'Blue glaze', thickness: 8, clay: fired, ...more });
const numbered = (label: string, outer: Ring, material = glaze(), holes: Ring[] = []): Numbered => ({ label, limit: 6, piece: { tile: label, material, whole: smallestRect(outer), shape: { outer, holes }, area: area([{ outer, holes }]), cut: false } as Piece });
const job = (clay: Partial<Job['clay']> = {}): Job => { const j = mural(); return { ...j, clay: { ...j.clay, ...clay } }; };
const read = (data: Uint8Array): Mesh => { const v = new DataView(data.buffer, data.byteOffset, data.byteLength), out: Mesh = []; for (let i = 0; i < v.getUint32(80, true); i++) for (let k = 3; k < 12; k++) out.push(v.getFloat32(84 + i * 50 + k * 4, true)); return out; };
const box = (m: Mesh) => [0, 1, 2].map(k => { const v = m.filter((_, i) => i % 3 === k); return Math.max(...v) - Math.min(...v); });

test('wet tiles are larger by what the test tile shrank', () => {
  // 100 / 88 = 1.13636 along the rolling direction and 100 / 90 = 1.11111 across it. A 60 x 40 tile standing upright lies with its long
  // side along the rolling direction: 68.182 x 44.444. The slab is 8 x (1.13636 + 1.11111) / 2 = 8.98990 thick.
  assert.deepEqual(growth(glaze())!.map(n => +n.toFixed(5)), [1.13636, 1.11111]);
  assert.equal(growth(glaze({ clay: { mark: 100, along: 88, across: null } })), null);
  const plan = clayPlan(job({ spares: 20 }), { material: glaze(), pieces: [numbered('A-1', rect(500, 300, 40, 60)), numbered('A-2', rect(0, 0, 60, 40)), numbered('A-3', rect(0, 100, 60, 41))] })!;
  assert.deepEqual(plan.tiles.map(t => [t.label, t.pieces.map(p => p.label), t.count]), [['A-1', ['A-1', 'A-2'], 3], ['A-3', ['A-3'], 2]]); // 2 + 0.4 and 1 + 0.2, rounded up
  const b = bounds([plan.tiles[0].wet.outer]);
  near(b.x1 - b.x0, 68.182, 0.002); near(b.y1 - b.y0, 44.444, 0.002); near(b.x0 + b.x1, 0, 1e-6); near(plan.thick, 8.98990, 1e-5);
  // Glaze on 3 of 60 x 40 and 2 of 60 x 41; clay 1.13636 x 1.11111 times that, 8.9899 thick.
  near(plan.glazed, 12120, 0.1); near(plan.litres, 12120 * 1.262626 * 8.98990 / 1e6, 1e-5); assert.equal(plan.made, 5);
  assert.equal(clayPlan(job(), { material: glaze({ clay: { mark: 100, along: null, across: null } }), pieces: [numbered('A-1', rect(0, 0, 60, 40))] }), null);
});

test('tiles of one shape share a cutter, also turned, but not mirrored', () => {
  const shape: Ring = [[0, 0], [60, 0], [60, 10], [20, 40], [0, 40]], turned = shape.map(([x, y]): Point => [200 - y, x]), mirrored = shape.map(([x, y]): Point => [-x, y]).reverse();
  assert.deepEqual(clayTiles([numbered('a', shape), numbered('b', turned), numbered('c', mirrored)], 0, [1, 1]).map(t => t.pieces.map(p => p.label)), [['a', 'b'], ['c']]);
});

test('a cutter is a closed solid of the size worked out by hand', () => {
  // 88 x 45 fired is 100 x 50 wet. Walls of 1 with round corners outside: 102 x 52. A 2 plate under 9 of wall stands 11 high.
  const tools = { ...CLAY_TOOLING, wall: 1, plate: 2, vent: 5 }, [tile] = clayTiles([numbered('A-12', rect(0, 0, 88, 45))], 0, growth(glaze())!), c = cutter(tile, tools, 9);
  assert.equal(openEdges(c.mesh), 0); assert.equal(c.text, 5); assert.equal(c.vents, 2); // 5000 mm² at one for each 2500
  box(c.mesh).forEach((v, i) => near(v, [102, 52, 11][i], 0.01));
  // Outside: 5000 + 300 x 1 + pi = 5303.14. Plate 2 x that, less two holes of 19.5 (a 32-sided circle), and 9 x (300 + pi) of wall. The number
  // adds 0.6 of its area inside and takes the same out of the underside, with the arrow, so the whole is less by the arrow alone.
  const plain = 2 * (5303.14 - 2 * 32 / 2 * 6.25 * Math.sin(Math.PI / 16)) + 9 * 303.14, less = plain - volume(c.mesh);
  assert.ok(less > 0.6 * 0.8 * 10 && less < 0.6 * 0.8 * 40, `the arrow is ${less} mm³`);
  // Nothing of it stands where the clay goes, except the number, 0.6 high.
  const inside = c.mesh.filter((_, i) => i % 3 === 2 && c.mesh[i] > 2.001 && Math.abs(c.mesh[i - 2]) < 49.9 && Math.abs(c.mesh[i - 1]) < 24.9);
  assert.ok(inside.length > 0 && inside.every(z => Math.abs(z - 2.6) < 1e-6));
  // A tile too small for a number or a hole still gets a cutter.
  const [small] = clayTiles([numbered('A-13', rect(0, 0, 9, 8))], 0, [1, 1]), s = cutter(small, tools, 9);
  assert.deepEqual([s.text, s.vents, openEdges(s.mesh)], [null, 0, 0]);
});

test('the number reads the right way round in the back of the tile and on the outside of the cutter', () => {
  // An L has its foot to the right of its stem. Seen from above the cutter it is mirrored: the foot is to the left.
  const tools = { ...CLAY_TOOLING, vent: 0 }, [tile] = clayTiles([numbered('L', rect(0, 0, 60, 40))], 0, [1, 1]), { mesh } = cutter(tile, tools, 9), points = (z: number) => { const out: Point[] = []; for (let i = 0; i < mesh.length; i += 3) if (Math.abs(mesh[i + 2] - z) < 1e-6) out.push([mesh[i], mesh[i + 1]]); return out; };
  for (const z of [2.6, 0.6]) {
    const all = points(z), top = Math.max(...all.map(p => p[1])), letter = z === 2.6 ? all : all.filter(p => p[1] > top - 5.8), b = bounds([letter]), stem = letter.filter(p => p[1] > b.y1 - 1);
    assert.ok(Math.min(...stem.map(p => p[0])) > (b.x0 + b.x1) / 2, `at ${z}`);
  }
  assert.ok(bounds(strokes('L', 6)).y1 === 3);
});

test('cutters are the same as those of the Python project, for its own test tile', () => {
  // Its files are read back: the ring at the top of the walls has the outline of the wet tile as its inner side. A cutter made here from that
  // outline is compared with the file. The two share no code.
  const at = (path: string) => new URL(`../../fabrication/examples/validation-cutters/${path}`, import.meta.url), set = JSON.parse(readFileSync(at('cutters.json'), 'utf8'));
  let marked = 0;
  for (const { piece, height_mm, vents_mm, id_text_mm } of set.cutters) {
    const theirs = read(readFileSync(at(`cutters/${piece}.stl`))), next = new Map<string, Point>(), key = (p: Point) => p.join();
    const edges: [Point, Point][] = [];
    for (let i = 0; i < theirs.length; i += 9) if ([2, 5, 8].every(k => theirs[i + k] > height_mm - 0.001)) for (let k = 0; k < 3; k++) edges.push([0, 1].map(e => [theirs[i + (k + e) % 3 * 3], theirs[i + (k + e) % 3 * 3 + 1]] as Point) as [Point, Point]);
    const twice = new Set(edges.map(([a, b]) => `${key(b)} ${key(a)}`));
    for (const [a, b] of edges) if (!twice.has(`${key(a)} ${key(b)}`)) next.set(key(a), b);
    const rings: Ring[] = [];
    while (next.size) { const ring: Ring = []; let k = next.keys().next().value!; while (next.has(k)) { const p = next.get(k)!; next.delete(k); ring.push(p); k = key(p); } rings.push(ring); }
    if (rings.length > 2) continue; // two of the seven go round another tile, which the app does not make
    const wet = poly(rings.sort((a, b) => ringArea(a) - ringArea(b))[0]);
    const tile: ClayTile = { label: piece, pieces: [], count: 1, fired: wet, wet }, mine = cutter(tile, CLAY_TOOLING, set.wet_thickness_mm);
    assert.equal(openEdges(mine.mesh), 0); box(mine.mesh).forEach((v, i) => near(v, box(theirs)[i], 0.02, piece));
    assert.equal(mine.vents, vents_mm.length, piece); assert.equal(mine.text, id_text_mm, piece); marked++;
    near(volume(mine.mesh) / volume(theirs), 1, 0.003, piece);
  }
  assert.equal(marked, 5);
});

test('every piece of the mural as clay gets a closed cutter that keeps its place on the plate', () => {
  const base = mural(), clay: Job = { ...base, materials: base.materials.map(m => m.id.startsWith('stone-') ? { ...m, type: 'tile' as const, clay: fired } : m) }, { stones, clays, maps } = cutPlan(clay);
  assert.equal(stones.length, 0); assert.equal(clays.reduce((n, c) => n + c.pieces.length, 0), maps.reduce((n, m) => n + m.pieces.length, 0));
  for (const c of clays) {
    const plan = clayPlan(clay, c)!, { files } = plates(clay, plan);
    assert.equal(plan.tiles.reduce((n, t) => n + t.pieces.length, 0) , c.pieces.length);
    assert.equal(plan.sheets.reduce((n, s) => n + s.placed.length, 0) + plan.tooBig.length, plan.tiles.length); assert.equal(files.length, plan.sheets.length);
    files.forEach((f, i) => {
      const m = read(f.data), v = [0, 1].map(k => m.filter((_, n) => n % 3 === k));
      assert.equal(openEdges(m), 0, `${c.material.name}, plate ${i + 1}`);
      for (const list of v) assert.ok(list.every(n => n > 4.98 && n < 251.02));
    });
    // Walls take 1.2 on each side and 4 stay free, so wet outlines on a plate are at least 6.4 apart: grown by 3.1 none meet.
    const cut = sheetPage(clay, plan).lines.filter(l => l.layer === 'CUT').map(l => poly(l.ring));
    for (let i = 0; i < Math.min(40, cut.length); i++) for (let k = 0; k < i; k++) assert.equal(area(intersect([cut[i]], [cut[k]])), 0);
  }
});

test('a slab for a machine lies face down, keeps the rolling direction, and holds every spare', () => {
  // Fired 80 x 40 is 90.909 x 44.444 wet. A notch at the lower right of the front is at the lower left (or, turned right round, the upper right) from behind.
  const j = job({ way: 'machine', slab: [400, 300], gap: 8, spares: 100, bit: 3 }), shape: Ring = [[0, 0], [60, 0], [60, 10], [80, 10], [80, 40], [0, 40]];
  const plan = clayPlan(j, { material: glaze(), pieces: [numbered('A-1', shape), numbered('A-2', shape.map(([x, y]): Point => [y + 300, -x]))] })!, { lines, texts } = sheetPage(j, plan), cut = lines.filter(l => l.layer === 'CUT');
  assert.equal(cut.length, 4); assert.equal(plan.sheets.length, 1);
  for (const { ring } of cut) {
    const b = bounds([ring]), high = Math.max(...ring.map(p => p[1])), low = Math.min(...ring.map(p => p[1]));
    near(b.x1 - b.x0, 90.909, 0.01); near(b.y1 - b.y0, 44.444, 0.01); assert.ok(b.x0 >= 8 - 1e-6 && b.y0 >= 8 - 1e-6 && b.x1 <= 392 && b.y1 <= 292);
    const corner = (x: number, y: number) => ring.some(p => Math.hypot(p[0] - x, p[1] - y) < 0.05);
    assert.equal(corner(b.x0, low), !corner(b.x1, high)); assert.ok(corner(b.x1, low) && corner(b.x0, high));
  }
  assert.ok(lines.some(l => l.layer === 'ID')); assert.ok(texts.some(t => /UNPROVEN/.test(t.text)) && texts.some(t => /face down/.test(t.text)));
  const dxf = slabDxf(j, plan); assert.match(dxf, /\nLAYER\n70\n5\n/); assert.match(dxf, /\n0\nLAYER\n2\nID\n/);
  // 1.5 mm of radius in a square inner corner reaches to 1.5 x (1.4142 - 1) = 0.62 mm of it.
  const wet = poly(shape); assert.equal(bitMisses(wet, 3, 0.6), true); assert.equal(bitMisses(wet, 3, 0.65), false); assert.equal(bitMisses(poly(rect(0, 0, 9, 9)), 3, 0.01), false);
  assert.match(plan.problems.join(' '), /inner corners too tight/);
});

test('tiles that cannot be made, or may warp, are named', () => {
  const list = [numbered('ring', rect(0, 0, 60, 60), glaze(), [rect(20, 20, 20, 20)]), numbered('huge', rect(0, 0, 300, 300)), numbered('thin', rect(0, 0, 25, 7)), numbered('long', rect(0, 0, 100, 20)), numbered('fine', rect(0, 0, 50, 40))];
  const plan = clayPlan(job(), { material: glaze(), pieces: list })!, about = (words: RegExp) => plan.problems.filter(p => words.test(p)).join();
  assert.match(about(/another tile inside/), /: ring\.$/); assert.match(about(/Do not fit/), /: huge\.$/); assert.match(about(/Narrower/), /: thin\.$/); assert.match(about(/Longer than/), /: huge\.$/); assert.match(about(/times as long/), /: long\.$/);
  assert.deepEqual(plan.tiles.map(t => t.label), ['huge', 'thin', 'long', 'fine']); assert.ok(!plan.problems.join().includes('fine'));
  const files = clayFiles(job(), plan), text = files[0].data as string;
  assert.deepEqual(files.map(f => f.name), ['READ ME.txt', 'list.csv', 'plates.svg', ...plan.sheets.map((_, i) => `plate-0${i + 1}.stl`)]);
  assert.match(text, /UNPROVEN/); assert.match(text, /100 mm wet was 88 mm along and 90 mm across/); assert.match(clayCsv(job(), plan), /\r\nfine,2,1,fine,50,40,56\.82,44\.44,1/);
});

test('a flat area keeps corners that lie on a straight line', () => {
  const out: Mesh = [], shape: Poly = { outer: [[0, 0], [5, 0], [10, 0], [10, 10], [5, 10], [0, 10]], holes: [[[2, 2], [2, 4], [2, 8], [8, 8], [8, 2]]] };
  flat(out, [shape], 0, false); flat(out, [shape], 3, true); upright(out, [shape], 0, 3);
  assert.equal(openEdges(out), 0); near(volume(out), 3 * 64, 1e-9); assert.equal(stl(out, 'x').length, 84 + out.length / 9 * 50);
});

test('a zip holds its files, with the checksum of the standard example', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const z = zip([{ name: 'a.txt', data: 'hello' }, { name: 'b', data: new Uint8Array([1, 2]) }]), v = new DataView(z.buffer), end = z.length - 22;
  assert.deepEqual([v.getUint32(end, true), v.getUint16(end + 10, true), v.getUint32(v.getUint32(end + 16, true), true)], [0x06054b50, 2, 0x02014b50]);
  assert.equal(new TextDecoder().decode(z.slice(30, 40)), 'a.txthello');
});

test('veins run one way: pieces are only turned right round', () => {
  // 100 x 60 with nothing free: a 50 x 20 piece whose veins stand upright on the wall lies on its side, 20 along the slab, so 5 x 1 fit on it. Any way round it is 2 x 3 or more.
  const m = glaze({ clay: null }), list = Array.from({ length: 6 }, (_, i) => numbered(`p${i}`, rect(i * 90, 7, 50, 20), m)), count = (grain: Material['grain']) => nest(list, [100, 60], 0, 0, [], grain).sheets.map(s => s.placed.map(p => { const b = bounds([p.shape.outer]); return [b.x1 - b.x0, b.y1 - b.y0].map(Math.round).join('x'); }));
  assert.deepEqual(count('level'), [Array(6).fill('50x20')]); assert.deepEqual(count('upright'), [Array(5).fill('20x50'), ['20x50']]);
  // In the mural every piece is turned by 0 or 180 degrees, so its first side keeps its slope.
  const base = mural(), one = { ...base, materials: base.materials.map(x => ({ ...x, grain: 'level' as const })) };
  for (const s of cutPlan(one).stones) for (const { placed } of s.sheets) for (const p of placed) { const [a, b] = p.piece.shape.outer, [c, d] = p.shape.outer; near(Math.abs((b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])), 0, 1e-6); }
});

test('clay is checked in the job file, and missing from older ones', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v12.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 12); assert.equal(old.stock.length, 1); assert.deepEqual(readJob(JSON.stringify(old)), addClay(old));
  const with_ = (patch: Partial<Material>) => () => { const j = mural(); j.materials[0] = { ...j.materials[0], ...patch }; return readJob(writeJob(j)); };
  assert.deepEqual(with_({ clay: fired })().materials[0].clay, fired);
  assert.throws(with_({ clay: { mark: 100, along: 101, across: 90 } }), /clay shrinks/); assert.throws(with_({ clay: { mark: 100, along: 40, across: 90 } }), /clay shrinks/); assert.throws(with_({ type: 'stone', clay: fired }), /only tile/);
});

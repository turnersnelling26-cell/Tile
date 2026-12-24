// Cut files: pieces arranged on real tiles or slabs, and the DXF and SVG written from that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { area, bounds, intersect, poly, rect, ringArea, sealed, signedArea, smallestRect, subtract, type Point, type Ring } from '../src/core/geometry.ts';
import { narrowPieces, inlayProblems } from '../src/core/checks.ts';
import { describeChanges } from '../src/core/changes.ts';
import { conflict, usedBy } from '../src/core/library.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { layoutSurface, type Piece } from '../src/core/layout.ts';
import { newOpening, starterMaterials } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { buyingCsv } from '../src/install/buying.ts';
import { fitArcs } from '../src/make/arcs.ts';
import { ARC_OFF, mapSvg, stoneDxf, stoneSvg } from '../src/make/cutfile.ts';
import { cutPlan, isWeak, labelPoint, nest, placedOf, toBuy, type Numbered, type StonePlan } from '../src/make/nest.ts';
import { buildScene } from '../src/view/scene.ts';
import { entryway } from '../samples/entryway.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { mural } from '../samples/mural-wall.ts';
import { app, save, shot, stored, type } from './browser.ts';
import { addStock } from './upgrade.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
const material = starterMaterials()[0];
const piece = (label: string, outer: Ring): Numbered => ({ label, limit: 6, piece: { tile: 'P001', material, whole: smallestRect(outer), shape: poly(outer), area: area([poly(outer)]), cut: false } as Piece });

test('pieces are arranged as worked out by hand', () => {
  // A 100 x 60 sheet with 5 round the edge leaves 90 x 50. With 2 between pieces, 40 x 20 pieces go two in a row (82) and two
  // rows deep (42): four on a sheet, and the fifth on the next. Each piece goes where its top is lowest. The two rows leave 6 on the
  // right (84 to 90) and 6 at the top (44 to 50). A 30 x 6 strip stands on the right, up to 30. The next would reach 62 there, so it lies at the top.
  const five = Array.from({ length: 5 }, (_, i) => piece(`p${i}`, rect(i * 100, 7, 40, 20))), strip = piece('strip', rect(0, 0, 30, 6));
  const { sheets, tooBig } = nest([...five, strip, piece('strip 2', rect(0, 0, 30, 6)), piece('long', rect(0, 0, 91, 5)), piece('deep', rect(0, 0, 60, 51))], [100, 60], 2, 5);
  assert.deepEqual(sheets.map(s => s.placed.map(p => p.label).sort()), [['p0', 'p1', 'p2', 'p3', 'strip', 'strip 2'], ['p4']]);
  assert.deepEqual(tooBig.map(p => p.label).sort(), ['deep', 'long']);
  const box = (label: string) => { const b = bounds([sheets[0].placed.find(p => p.label === label)!.shape.outer]); return [b.x0, b.y0, b.x1, b.y1].map(v => +v.toFixed(6)); };
  assert.deepEqual(['p0', 'p1', 'p2', 'strip', 'strip 2'].map(box), [[5, 5, 45, 25], [47, 5, 87, 25], [5, 27, 45, 47], [89, 5, 95, 35], [5, 49, 35, 55]]);
});

test('shapes go into each other, where their rectangles would not', () => {
  // Two corners of 60 x 60 with arms 10 wide, and a 46 x 46 square. Rectangles take 60 + 60 + 46 = 166 in a row. Turned corners lie inside one
  // another, and the square fits between the arms (50 less the gap of 2): all of it on a sheet of 80 x 80, where two rectangles do not fit.
  const corner: Ring = [[0, 0], [60, 0], [60, 10], [10, 10], [10, 60], [0, 60]], { sheets, tooBig } = nest([piece('a', corner), piece('b', corner), piece('c', rect(0, 0, 46, 46))], [80, 80], 2, 0);
  assert.deepEqual([sheets.length, tooBig.length, sheets[0].placed.length], [1, 0, 3]);
  // Two right triangles of 80 x 50 with a gap of 2: side by side as rectangles they are 162 long, turned together about 86.
  const half: Ring = [[0, 0], [80, 0], [0, 50]];
  assert.equal(nest([piece('a', half), piece('b', half)], [90, 54], 2, 0).sheets.length, 1);
});

test('stone on hand is used first, the smallest piece first, and only the rest is bought', () => {
  // 40 x 20 pieces, no gap, no margin. The 45 x 25 offcuts hold one each and the 50 x 85 slab, turned to 85 x 50, four; a new 100 x 60 sheet
  // holds seven: 6 lying (2 across, 3 up) leave 20 x 60, where one stands. Of 14 pieces, 2 + 4 are on hand, 7 fill a new sheet and 1 is on another.
  const have = [{ id: 'slab', material: material.id, name: 'Slab', size: [50, 85] as [number, number], count: 1 }, { id: 'off', material: material.id, name: 'Offcut', size: [25, 45] as [number, number], count: 2 }];
  const list = Array.from({ length: 14 }, (_, i) => piece(`p${i}`, rect(i * 100, 7, 40, 20))), { sheets, tooBig } = nest(list, [100, 60], 0, 0, have);
  assert.deepEqual(sheets.map(s => [s.stock?.name ?? null, s.size, s.placed.length]), [['Offcut', [45, 25], 1], ['Offcut', [45, 25], 1], ['Slab', [85, 50], 4], [null, [100, 60], 7], [null, [100, 60], 1]]);
  assert.deepEqual(tooBig, []);
  // One sheet and 20 of 60 of the next: 1.33. With 10% waste 1.47, so 2; with 60% 2.13, so 3.
  const plan = { sheets } as StonePlan;
  assert.deepEqual([toBuy(plan, 1.1), toBuy(plan, 1.6), toBuy({ sheets: sheets.slice(0, 3) } as StonePlan, 1.1)], [2, 3, 0]);
  // A piece too long for a new sheet can still come out of a slab on hand.
  const long = nest([piece('long', rect(0, 0, 150, 10))], [100, 60], 0, 0, [{ ...have[0], size: [160, 20] }]);
  assert.deepEqual([long.tooBig.length, long.sheets[0].stock?.name], [0, 'Slab']);
});

/** The least distance from a corner of `a` to an edge of `b`. */
const apart = (a: Ring, b: Ring): number => Math.min(...a.flatMap(([x, y]) => b.map(([x0, y0], i) => {
  const [x1, y1] = b[(i + 1) % b.length], dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
})));

/** Everything that must hold for a job's cut files. */
function sound(job: Job) {
  const { stones, maps, failed } = cutPlan(job), { cutGap, cutMargin } = job.rules;
  assert.deepEqual(failed, []);
  const labels = maps.flatMap(m => m.pieces.map(p => p.label));
  assert.equal(new Set(labels).size, labels.length, 'no number is used twice');
  assert.deepEqual(stones.flatMap(s => [...placedOf(s), ...s.tooBig].map(p => p.label)).sort(), [...labels].sort(), 'every piece is on a sheet or reported');
  for (const { material, sheets } of stones) for (const { placed, size: [w, h] } of sheets) {
    const inside = [poly(rect(cutMargin - 0.01, cutMargin - 0.01, w - 2 * cutMargin + 0.02, h - 2 * cutMargin + 0.02))];
    for (const p of placed) {
      assert.equal(p.piece.material, material);
      near(area([p.shape]), p.piece.area, 0.5, p.label);
      assert.equal(Math.sign(signedArea(p.shape.outer)), Math.sign(signedArea(p.piece.shape.outer)), 'turned, not flipped');
      // The same shape: every side has kept its length.
      const steps = (r: Ring) => r.map((q, i) => Math.hypot(q[0] - r[(i + 1) % r.length][0], q[1] - r[(i + 1) % r.length][1]));
      steps(p.shape.outer).forEach((n, i) => near(n, steps(p.piece.shape.outer)[i], 1e-6));
      near(area(intersect([p.shape], inside)), area([p.shape]), 0.5, `${p.label} is on the sheet:`);
    }
    // No two are closer than the gap. Only neighbors are measured.
    const boxes = placed.map(p => bounds([p.shape.outer])), g = cutGap;
    placed.forEach((a, i) => placed.slice(i + 1).forEach((b, k) => {
      const [p, q] = [boxes[i], boxes[i + 1 + k]];
      if (p.x0 > q.x1 + g || q.x0 > p.x1 + g || p.y0 > q.y1 + g || q.y0 > p.y1 + g) return;
      assert.ok(Math.min(apart(a.shape.outer, b.shape.outer), apart(b.shape.outer, a.shape.outer)) > g - 0.02, `${a.label} is too close to ${b.label}`);
      assert.ok(area(intersect([a.shape], [b.shape])) === 0);
    }));
  }
  return { stones, maps };
}

test('every piece of the entryway and the mural is numbered once, on a sheet, the right way up, and clear of the others', () => {
  const { maps } = sound(entryway());
  assert.deepEqual(maps.map(m => m.letter), ['A', 'B']);
  assert.ok(maps[0].pieces.some(p => p.label === 'A-1.10.3') && maps[0].pieces.some(p => p.label === 'A-C4.1') && maps[1].pieces.some(p => p.label === 'B-1'));
  sound(mural());
});

/** Reads a DXF back: closed outlines and texts by layer. */
function readDxf(text: string) {
  const rows = text.trimEnd().split('\n'), pairs = rows.flatMap((c, i) => i % 2 ? [] : [[Number(c), rows[i + 1]] as [number, string]]);
  const lines: { layer: string; closed: boolean; ring: Ring; bulges: number[] }[] = [], texts: { layer: string; text: string; height: number }[] = [];
  let kind = '', x = 0;
  for (const [code, value] of pairs) {
    if (code === 0) { kind = value; if (kind === 'POLYLINE') lines.push({ layer: '', closed: false, ring: [], bulges: [] }); if (kind === 'TEXT') texts.push({ layer: '', text: '', height: 0 }); }
    else if (kind === 'POLYLINE') { if (code === 8) lines.at(-1)!.layer = value; if (code === 70) lines.at(-1)!.closed = value === '1'; }
    else if (kind === 'VERTEX') {
      if (code === 10) x = Number(value);
      if (code === 20) { lines.at(-1)!.ring.push([x, Number(value)]); lines.at(-1)!.bulges.push(0); }
      if (code === 42) lines.at(-1)!.bulges[lines.at(-1)!.bulges.length - 1] = Number(value);
    }
    else if (kind === 'TEXT') { if (code === 8) texts.at(-1)!.layer = value; if (code === 1) texts.at(-1)!.text = value; if (code === 40) texts.at(-1)!.height = Number(value); }
  }
  return { lines, texts, end: pairs.at(-1) };
}

/** An outline of lines and arcs as points, 16 to an arc. An arc with bulge b over a chord of 2h stands b * h high in its middle, to the right of
 *  its way when it turns anticlockwise. */
const drawn = (at: Ring, bulges: number[]): Ring => at.flatMap((p, i): Ring => {
  const q = at[(i + 1) % at.length], b = bulges[i];
  if (!b) return [p];
  const h = Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, u = [(q[0] - p[0]) / h / 2, (q[1] - p[1]) / h / 2], radius = h * (1 + b * b) / (2 * b), up = radius - b * h; // from the chord to the middle of the circle, to the left
  const c = [(p[0] + q[0]) / 2 - u[1] * up, (p[1] + q[1]) / 2 + u[0] * up], start = Math.atan2(p[1] - c[1], p[0] - c[0]);
  return Array.from({ length: 16 }, (_, k): Point => { const a = start + 4 * Math.atan(b) * k / 16; return [c[0] + Math.abs(radius) * Math.cos(a), c[1] + Math.abs(radius) * Math.sin(a)]; });
});
/** The furthest any corner of `a` is from the line of `b`. */
const furthest = (a: Ring, b: Ring) => Math.max(...a.map(p => apart([p], b)));

test('short lines become arcs, close to the drawing', () => {
  // A slot 100 long with round ends of radius 20: two lines and two half circles, whose bulge is 1.
  const end = (x: number, from: number): Ring => Array.from({ length: 33 }, (_, i) => { const a = (from + i * 180 / 32) * Math.PI / 180; return [x + 20 * Math.cos(a), 20 * Math.sin(a)]; });
  const slot = [...end(100, -90), ...end(0, 90)], s = fitArcs(slot, 0.05);
  assert.deepEqual(s.map(x => Math.abs(+x.bulge.toFixed(4))).sort(), [0, 0, 1, 1]);
  assert.deepEqual(fitArcs([...slot].reverse(), 0.05).map(x => +x.bulge.toFixed(4)).sort(), [-1, -1, 0, 0], 'the other way round it turns the other way');
  near(ringArea(drawn(s.map(x => x.at), s.map(x => x.bulge))), 100 * 40 + Math.PI * 400, 10);
  assert.equal(fitArcs(rect(0, 0, 50, 20), 0.05).length, 4);
  const pieces = cutPlan(entryway()).maps.flatMap(m => m.pieces), fitted = pieces.map(p => fitArcs(p.piece.shape.outer, ARC_OFF));
  fitted.forEach((f, i) => {
    const own = pieces[i].piece.shape.outer, line = drawn(f.map(x => x.at), f.map(x => x.bulge));
    assert.ok(furthest(own, line) < ARC_OFF + 0.02 && furthest(line, own) < 2 * ARC_OFF + 0.02, pieces[i].label);
  });
  const count = (list: unknown[][]) => list.reduce((n, l) => n + l.length, 0);
  // Most of its lines are about 3 mm long, on curves too tight to be further than this from an arc.
  assert.ok(count(fitted) < 0.7 * count(pieces.map(p => p.piece.shape.outer)), `${count(fitted)} of ${count(pieces.map(p => p.piece.shape.outer))}`);
});

test('the DXF holds every outline at full size, its number, and the warning', () => {
  const job = mural(), { stones } = cutPlan(job);
  assert.match(stones.map(s => stoneDxf(job, s)).join(''), /\n42\n-?0\.\d+\n/); // curves are arcs
  for (const s of stones) {
    const text = stoneDxf(job, s), { lines, texts, end } = readDxf(text), of = (layer: string) => lines.filter(l => l.layer === layer), placed = placedOf(s);
    assert.deepEqual(end, [0, 'EOF']);
    assert.match(text, /^[\x20-\x7e\n]*$/, 'plain text only, for old programs');
    assert.match(text, /\$INSUNITS\n70\n4\n/); // millimetres
    assert.equal(of('CUT').length, placed.reduce((n, p) => n + 1 + p.shape.holes.length, 0));
    assert.ok(of('CUT').every(l => l.closed));
    near(of('CUT').reduce((a, l) => a + signedArea(drawn(l.ring, l.bulges)), 0), placed.reduce((a, p) => a + signedArea(p.shape.outer) + p.shape.holes.reduce((h, r) => h + signedArea(r), 0), 0), placed.length * 5);
    for (const l of of('SHEET')) { const b = bounds([l.ring]); near(b.x1 - b.x0, 609.6, 0.001); near(b.y1 - b.y0, 609.6, 0.001); }
    assert.equal(of('SHEET').length, s.sheets.length);
    const [ruler] = of('NOTE'); near(Math.hypot(ruler.ring[1][0] - ruler.ring[0][0], ruler.ring[1][1] - ruler.ring[0][1]), 100, 0.001);
    assert.deepEqual(texts.filter(t => t.layer === 'LABEL').map(t => t.text).sort(), placed.map(p => p.label).sort());
    assert.ok(texts.some(t => /UNPROVEN until a test piece has been cut and measured/.test(t.text)));
    assert.equal(stoneDxf(job, s), text, 'the same job gives the same file');
  }
});

test('the SVG and the numbered map are at full size', () => {
  const job = mural(), { stones, maps } = cutPlan(job), svg = stoneSvg(job, stones[0]);
  const size = (s: string) => { const [, w, h, box] = /width="([\d.]+)mm" height="([\d.]+)mm" viewBox="([^"]+)"/.exec(s)!; return { w: +w, h: +h, box: box.split(' ').map(Number) }; };
  for (const s of [svg, ...maps.map(m => mapSvg(job, m))]) { const { w, h, box } = size(s); assert.equal(w, box[2]); assert.equal(h, box[3]); assert.match(s, /UNPROVEN/); }
  const branch = maps.find(m => m.layer.id === 'mural')!, map = mapSvg(job, branch);
  assert.ok(size(map).w >= 96 * 25.4 && size(map).w < 96 * 25.4 + 25);
  assert.equal(map.match(/text-anchor/g)!.length, branch.pieces.length);
  // A name cannot break the file.
  assert.match(mapSvg({ ...job, name: 'A <b> & "c"' }, branch), /A &lt;b&gt; &amp; &quot;c&quot;/);
});

test('a number sits inside its piece, also when the middle is hollow', () => {
  const u: Ring = [[0, 0], [100, 0], [100, 80], [70, 80], [70, 20], [20, 20], [20, 80], [0, 80]], { at: [x, y], room } = labelPoint(poly(u));
  assert.ok(area(intersect([poly(rect(x - room / 2, y - room / 2, room, room))], [poly(u)])) > room * room * 0.99);
  assert.ok(room > 10);
});

test('a spur too thin to cut is found, and a rounded corner is not', () => {
  assert.equal(isWeak(piece('a', rect(0, 0, 50, 50))), false);
  assert.equal(isWeak(piece('b', [[0, 0], [50, 0], [50, 50], [25, 50], [25, 60], [23, 60], [23, 50], [0, 50]])), true);
  assert.equal(isWeak(piece('c', [[0, 0], [50, 0], [50, 50], [26, 50], [26, 60], [25, 60], [25, 50], [0, 50]])), true);
  // This leaf of the entryway was once called weak for a strip .08 mm wide along its long straight side, where a 5.7 mm disc fits all the way.
  assert.equal(isWeak(piece('d', [[1317.27, 1325.24], [1319, 1324.61], [1320.06, 1323.21], [1320.16, 1321.41], [1319.48, 1320.24], [1239.52, 1240.05], [1239.29, 1239.98], [1227.99, 1228.67], [1226.54, 1227.86], [1224.23, 1228.14], [1222.4, 1230.25], [1223.26, 1232.81],
    [1231.42, 1267.56], [1232.33, 1270.71], [1232.2, 1273.1], [1229.69, 1276.27], [1233.86, 1279.04], [1238.33, 1288.67], [1247.24, 1304.34], [1256.26, 1313.43], [1272.24, 1321.89], [1292.86, 1325.63], [1304.82, 1325.91]])), false);
});

test('the inlay of the entryway has no spurs, and the Drawing and Cutting tabs count the same pieces', () => {
  const job = entryway(), inlay = (j: Job) => layoutSurface(j, 'entry-floor').layers.slice(1).flatMap(l => l.pieces);
  assert.deepEqual(cutPlan(job).maps.flatMap(m => m.pieces.filter(isWeak).map(p => p.label)), []);
  // Cutting it off after the shop rules leaves thin parts, and both tabs show them.
  // Posts beside the medallion and through the border.
  for (const [x, y, w, h] of [[700, 700, 500, 600], [1200, 1000, 300, 180], [100, 600, 130, 300]]) {
    const off: Job = { ...job, surfaces: job.surfaces.map(s => ({ ...s, openings: [...s.openings, newOpening('post', 'Post', 'obstacle', x, y, w, h)] })) };
    const layout = layoutSurface(off, 'entry-floor'), red = new Set(narrowPieces(off, layout)), drawn = inlay(off).filter(p => p.weak || p.thin).length;
    assert.ok(drawn > 0);
    assert.equal(cutPlan(off).maps.flatMap(m => m.pieces.filter(isWeak)).length, drawn);
    assert.equal(layout.layers.slice(1).flatMap(l => l.pieces).filter(p => red.has(p)).length, drawn);
  }
});

test('no piece has a hairline slit, which would crack it', () => {
  // The engine left one of 1.5 mm² in a leaf of the mural, 0.04 mm wide.
  for (const job of [mural(), entryway()]) for (const m of cutPlan(job).maps) for (const { label, piece: { shape } } of m.pieces)
    assert.deepEqual(subtract([sealed(shape, 0.2)], [shape]).filter(p => area([p]) > 0.2), [], label);
  const slit: Ring = [[0, 0], [40, 0], [40, 20], [0, 20], [0, 10.05], [30, 10], [0, 9.95]];
  assert.ok(Math.abs(area([sealed(poly(slit), 0.2)]) - 800) < 0.1); assert.deepEqual(sealed(poly(rect(0, 0, 40, 20)), 0.2).outer.length, 4);
});

test('the buying list says how many tiles or slabs the arranged pieces take', () => {
  const job = mural(), { stones } = cutPlan(job), { items } = jobTakeoff(job);
  for (const s of stones) assert.ok(items.find(i => i.material === s.material)!.notes.some(n => n.includes(`take ${s.sheets.length} ${s.sheets.length === 1 ? 'tile or slab' : 'tiles or slabs'}. New ones are 24 in × 24 in.`)), s.material.name);
  assert.equal(cutPlan(backsplash()).stones.length, 0, 'plain field tile has no cut files');
});

test('the mural sample is up to date, clean and complete', () => {
  const job = mural(), layout = layoutSurface(job, 'mural-wall');
  assert.equal(readFileSync(new URL('../samples/mural-wall.json', import.meta.url), 'utf8'), writeJob(job), 'run: node samples/mural-wall.ts');
  assert.deepEqual(narrowPieces(job, layout), []); assert.deepEqual(inlayProblems(layout), []);
  assert.deepEqual(cutPlan(job).maps.flatMap(m => m.pieces.filter(isWeak).map(p => p.label)), []);
  assert.deepEqual(layout.layers.map(l => l.note), [null, null, null]);
  const [field, frame, art] = layout.layers.map(l => l.pieces.map(p => p.shape));
  assert.deepEqual([area(intersect(field, frame)), area(intersect(field, art)), area(intersect(frame, art))], [0, 0, 0]);
  assert.deepEqual(buildScene(job).failed, []);
});

test('cut files are made in the real app', async () => {
  const page = await app({ acceptDownloads: true });
  page.setDefaultTimeout(15000);
  await page.getByRole('button', { name: /mural wall sample/ }).click();
  await shot(page, 'mural');
  await page.getByRole('button', { name: '3D view' }).click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  await shot(page, 'mural-room');
  await page.getByRole('button', { name: 'Cutting' }).click();
  const row = page.locator('tr', { hasText: 'Thassos white' });
  await row.getByRole('button', { name: 'Show' }).click();
  await page.locator('svg.sheet').first().waitFor();
  await shot(page, 'cutting');
  const get = async (button: ReturnType<typeof page.getByRole>) => {
    const [d] = await Promise.all([page.waitForEvent('download'), button.click()]), chunks: Buffer[] = [];
    for await (const c of await d.createReadStream()) chunks.push(c as Buffer);
    return { name: d.suggestedFilename(), text: Buffer.concat(chunks).toString('utf8') };
  };
  const job = mural(), { stones, maps } = cutPlan(job), dxf = await get(row.getByRole('button', { name: 'DXF' }));
  assert.equal(dxf.name, 'sample-mural-wall-thassos-white.dxf');
  assert.equal(dxf.text, stoneDxf(job, stones.find(s => s.material.name === 'Thassos white')!));
  const map = await get(page.getByRole('button', { name: /^B: Mural wall, Magnolia and moon/ }));
  assert.equal(map.text, mapSvg(job, maps[1]));
  // A wider gap is kept in the job and changes the arrangement.
  const before = await page.locator('svg.sheet').count();
  await type(page, 'Between pieces', '2');
  await page.waitForFunction(n => document.querySelectorAll('svg.sheet').length > n, before);
  await save(page);
});

test('stone on hand is entered in the real app, and comes off the buying list', async () => {
  const page = await app({ acceptDownloads: true });
  page.setDefaultTimeout(15000);
  await page.getByRole('button', { name: /mural wall sample/ }).click();
  await page.getByRole('button', { name: 'Cutting' }).click();
  await page.getByRole('button', { name: 'Add stone on hand' }).click();
  await page.getByLabel('Stone on hand 1 material').selectOption({ label: 'Crema Marfil' });
  await type(page, 'Stone on hand 1 name', 'Shelf B');
  await type(page, 'Stone on hand 1 width', '48'); await type(page, 'Stone on hand 1 height', '40');
  const row = page.locator('tr', { hasText: 'Crema Marfil' }).first();
  await row.getByText('1 on hand').waitFor();
  await row.getByRole('button', { name: 'Show' }).click();
  await page.getByText('1: on hand, Shelf B, 48 in × 40 in').waitFor();
  await shot(page, 'stock');
  await page.getByRole('button', { name: 'Buying list' }).click();
  const line = page.locator('tr', { hasText: 'Crema Marfil' });
  await line.getByText('the pieces take 1 tile or slab, which is on hand').waitFor();
  await line.getByText('0 tiles or slabs').waitFor(); await line.getByText('$0.00').waitFor();
  await shot(page, 'stock-buying');
  await save(page);
  const saved = readJob(await stored(page)), crema = saved.materials.find(m => m.name === 'Crema Marfil')!;
  assert.deepEqual(saved.stock, [{ id: 'stock', material: crema.id, name: 'Shelf B', size: [1219.2, 1016], count: 1 }]);
  const { stones } = sound(saved);
  assert.match(stoneDxf(saved, stones.find(s => s.material === crema)!), /on hand: Shelf B, 1219\.2 x 1016/);
  assert.match(buyingCsv(saved), /Crema Marfil.*,0,tiles or slabs,/);
  // It cannot be taken out of the job while some of it is entered here.
  assert.deepEqual(usedBy({ ...saved, layers: [] }, crema.id).map(u => u.name), ['stone on hand: Shelf B']);
});

test('stone on hand is checked, told in the history, and missing from older files', () => {
  const job: Job = { ...mural(), stock: [{ id: 'a', material: 'stone-crema', name: 'A', size: [500, 400], count: 2 }] }, broken = (patch: object) => () => writeJob({ ...job, stock: [{ ...job.stock[0], ...patch }] });
  assert.deepEqual(readJob(writeJob(job)), job);
  assert.throws(broken({ material: 'gone' }), /no material "gone"/); assert.throws(broken({ count: 1.5 }), /whole number/); assert.throws(broken({ size: [0, 5] }), /size/);
  assert.throws(broken({ material: job.materials.find(m => m.type === 'grout')!.id }), /not a rectangular/);
  assert.deepEqual(describeChanges(job, { ...job, stock: [{ ...job.stock[0], count: 1 }] }), ['Stone on hand, A: how many 2 → 1']);
  assert.match(conflict(job, { ...job.materials.find(m => m.id === 'stone-crema')!, shape: 'hexagon' })!, /./);
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v11.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 11); assert.deepEqual(readJob(JSON.stringify(old)), addStock(old));
});

// Cut files: pieces arranged on real tiles or slabs, and the DXF and SVG written from that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { area, bounds, intersect, poly, rect, signedArea, smallestRect, type Ring } from '../src/core/geometry.ts';
import { narrowPieces, inlayProblems } from '../src/core/checks.ts';
import { writeJob, type Job } from '../src/core/job.ts';
import { layoutSurface, type Piece } from '../src/core/layout.ts';
import { newOpening, starterMaterials } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { mapSvg, stoneDxf, stoneSvg } from '../src/make/cutfile.ts';
import { cutPlan, isWeak, labelPoint, nest, type Numbered } from '../src/make/nest.ts';
import { buildScene } from '../src/view/scene.ts';
import { entryway } from '../samples/entryway.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { mural } from '../samples/mural-wall.ts';
import { app, save, shot, type } from './browser.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
const material = starterMaterials()[0];
const piece = (label: string, outer: Ring): Numbered => ({ label, limit: 6, piece: { tile: 'P001', material, whole: smallestRect(outer), shape: poly(outer), area: area([poly(outer)]), cut: false } as Piece });

test('pieces are arranged as worked out by hand', () => {
  // A 100 x 60 sheet with 5 round the edge leaves 90 x 50. With 2 between pieces, 40 x 20 pieces go two in a row (82) and two
  // rows deep (42): four on a sheet, and the fifth on the next. A 30 x 6 strip goes in the first row with room: beside the fifth
  // (40 + 2 + 30 = 72). The next is beside no one (74 + 30 > 90), so it starts a row in the 6 left on the first sheet: 42 + 2 + 6 = 50.
  const five = Array.from({ length: 5 }, (_, i) => piece(`p${i}`, rect(i * 100, 7, 40, 20))), strip = piece('strip', rect(0, 0, 30, 6));
  const { sheets, tooBig } = nest([...five, strip, piece('strip 2', rect(0, 0, 30, 6)), piece('long', rect(0, 0, 91, 5)), piece('deep', rect(0, 0, 60, 51))], [100, 60], 2, 5);
  assert.deepEqual(sheets.map(s => s.map(p => p.label)), [['p0', 'p1', 'p2', 'p3', 'strip 2'], ['p4', 'strip']]);
  assert.deepEqual(tooBig.map(p => p.label).sort(), ['deep', 'long']);
  const box = (n: number) => { const b = bounds([sheets[0][n].shape.outer]); return [b.x0, b.y0, b.x1, b.y1].map(v => +v.toFixed(6)); };
  assert.deepEqual([box(0), box(1), box(2), box(4)], [[5, 5, 45, 25], [47, 5, 87, 25], [5, 27, 45, 47], [5, 49, 35, 55]]);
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
  assert.deepEqual(stones.flatMap(s => [...s.sheets.flat(), ...s.tooBig].map(p => p.label)).sort(), [...labels].sort(), 'every piece is on a sheet or reported');
  for (const { material, sheets, sheet: [w, h] } of stones) for (const placed of sheets) {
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
  const lines: { layer: string; closed: boolean; ring: Ring }[] = [], texts: { layer: string; text: string; height: number }[] = [];
  let kind = '', x = 0;
  for (const [code, value] of pairs) {
    if (code === 0) { kind = value; if (kind === 'POLYLINE') lines.push({ layer: '', closed: false, ring: [] }); if (kind === 'TEXT') texts.push({ layer: '', text: '', height: 0 }); }
    else if (kind === 'POLYLINE') { if (code === 8) lines.at(-1)!.layer = value; if (code === 70) lines.at(-1)!.closed = value === '1'; }
    else if (kind === 'VERTEX') { if (code === 10) x = Number(value); if (code === 20) lines.at(-1)!.ring.push([x, Number(value)]); }
    else if (kind === 'TEXT') { if (code === 8) texts.at(-1)!.layer = value; if (code === 1) texts.at(-1)!.text = value; if (code === 40) texts.at(-1)!.height = Number(value); }
  }
  return { lines, texts, end: pairs.at(-1) };
}

test('the DXF holds every outline at full size, its number, and the warning', () => {
  const job = mural(), { stones } = cutPlan(job);
  for (const s of stones) {
    const text = stoneDxf(job, s), { lines, texts, end } = readDxf(text), of = (layer: string) => lines.filter(l => l.layer === layer), placed = s.sheets.flat();
    assert.deepEqual(end, [0, 'EOF']);
    assert.match(text, /^[\x20-\x7e\n]*$/, 'plain text only, for old programs');
    assert.match(text, /\$INSUNITS\n70\n4\n/); // millimetres
    assert.equal(of('CUT').length, placed.reduce((n, p) => n + 1 + p.shape.holes.length, 0));
    assert.ok(of('CUT').every(l => l.closed));
    near(of('CUT').reduce((a, l) => a + signedArea(l.ring), 0), placed.reduce((a, p) => a + signedArea(p.shape.outer) + p.shape.holes.reduce((h, r) => h + signedArea(r), 0), 0), placed.length * 0.5);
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
  assert.ok(size(map).w >= 72 * 25.4 && size(map).w < 72 * 25.4 + 25);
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

test('the buying list says how many tiles or slabs the arranged pieces take', () => {
  const job = mural(), { stones } = cutPlan(job), { items } = jobTakeoff(job);
  for (const s of stones) assert.ok(items.find(i => i.material === s.material)!.notes.some(n => n.includes(`take ${s.sheets.length} tiles or slabs of 24 in × 24 in`)), s.material.name);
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
  const map = await get(page.getByRole('button', { name: /^B: Mural wall, Gardenia branch/ }));
  assert.equal(map.text, mapSvg(job, maps[1]));
  // A wider gap is kept in the job and changes the arrangement.
  const before = await page.locator('svg.sheet').count();
  await type(page, 'Between pieces', '2');
  await page.waitForFunction(n => document.querySelectorAll('svg.sheet').length > n, before);
  await save(page);
});

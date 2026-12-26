// Stone sheets that repeat and lock together (core/lockArt.ts): four of them side by side leave no gap, no overlap and no straight joint, and a wall of them is counted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { artReport, putArt } from '../server/art.ts';
import { FRONT, MADE_ART, madeArt, placeArt } from '../src/core/artShelf.ts';
import { areaOf, type P } from '../src/core/geoArt.ts';
import { area, bounds, intersect, ringArea } from '../src/core/geometry.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { LOCK_ART, lockOutline, lockSheet, lockWall, sheetsOf } from '../src/core/lockArt.ts';
import { drawSheet } from '../src/core/lockDraw.ts';
import { LOCK_LOOKS } from '../src/core/lockLooks.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { speak } from '../src/install/spanish.ts';
import { lockHtml, lockNote } from '../src/install/lockPage.ts';

test('Four different sheets, in the library, each of three stones', () => {
  assert.ok(LOCK_ART.length >= 4); assert.deepEqual(LOCK_ART.map(a => a.id), Object.keys(LOCK_LOOKS)); assert.ok(FRONT.some(id => id.startsWith('lock-')));
  for (const a of LOCK_ART) { assert.ok(MADE_ART.includes(a)); assert.equal(new Set(lockSheet(a.id)!.pieces.map(p => p.s)).size, 3); }
});
for (const { id } of LOCK_ART) test(`${id}: every line of a sheet is a line of the same sheet or of a neighbor, so nothing is left open or covered twice, and no joint between sheets is straight`, () => {
  const { side, drop, pieces } = lockSheet(id)!, S = side * 1000, seen = new Map<string, number>();
  // The same point of every sheet has one name: a step to the next column goes down by the drop as well.
  const k = (x: number, y: number) => { const X = Math.round(x * 1000), i = Math.floor(X / S), Y = Math.round(y * 1000) - i * drop * S; return `${X - i * S},${Y - Math.floor(Y / S) * S}`; }; assert.equal(drop, 0.5, 'a half drop');
  assert.ok(Math.abs(pieces.reduce((n, q) => n + areaOf(q.p), 0) - side * side) < 0.05, 'as large as the square it repeats by');
  const turn = pieces.map(({ p }) => Math.sign(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0))); assert.equal(new Set(turn).size, 1);
  for (const { p } of pieces) p.forEach(([x, y], i) => { const [a, b] = p[(i + 1) % p.length], A = k(x, y), B = k(a, b); if (A !== B) seen.set(`${A} ${B}`, (seen.get(`${A} ${B}`) ?? 0) + 1); });
  for (const [line, n] of seen) { const [a, b] = line.split(' '); assert.equal(n, 1, line); assert.equal(seen.get(`${b} ${a}`), 1, `nothing on the other side of ${line}`); }
  // The outline hangs together, has no hole, and no part of it runs straight for more than 3 in.
  const out = lockOutline(lockSheet(id)!); assert.ok(out.length <= 2 && ringArea(out[0].outer) > 0.6 * side * side, `${out.length} parts`);
  const ring = out[0].outer; for (let i = 0; i < ring.length; i++) for (let j = 2; j < 60; j++) { const a = ring[i], b = ring[(i + j) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 3) continue; let off = 0; for (let m = 1; m < j; m++) { const q = ring[(i + m) % ring.length]; off = Math.max(off, Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / l); } assert.ok(off > 0.02, `straight from ${a} to ${b}`); break; }
});
for (const [w, h] of [[36, 96], [59.75, 81.7]] as P[]) for (const { id } of LOCK_ART) test(`${id} on ${w} x ${h} in: full to the edges, whole sheets all alike, nothing weak`, () => {
  const wall = lockWall(id, w, h), job = newJob('j', 'J', 'in'); job.surfaces = [newSurface('s', 'Wall', 'wall', (w + 0.25) * 25.4, (h + 0.25) * 25.4)]; job.layers = [];
  assert.ok(Math.abs(wall.pieces.reduce((n, q) => n + areaOf(q.p), 0) - w * h) < 0.002 * w * h);
  const put = placeArt(job, madeArt(id, w, h), { surface: 's', as: 'inlay' }), pieces = layoutSurface(put.job, 's').layers[0].pieces, size = pieces.map(p => area([p.shape]) / 645.16), share = size.reduce((a, b) => a + b, 0) / w / h;
  assert.equal(pieces.filter(p => p.thin || p.weak).length, 0); assert.ok(share > 0.87 && share < 0.92, `${share} stone`); assert.ok(Math.min(...size) > 0.05, `${Math.min(...size)}`);
  const box = pieces.map(p => bounds([p.shape.outer])); pieces.forEach((p, i) => { for (let j = i + 1; j < pieces.length; j++) { const a = box[i], b = box[j]; if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) assert.ok(area(intersect([p.shape], [pieces[j].shape])) < 1, `pieces ${i} and ${j} overlap`); } });
  // Counted: whole and cut ones are all there is, and together they hold at least the wall.
  const s = sheetsOf(madeArt(id, w, h))!; assert.equal(s.whole + s.cut, s.hung.length); assert.ok(s.whole >= 1 && s.hung.length * 225 >= w * h && s.fewest <= s.hung.length && s.fewest * 225 > w * h * 0.95);
  assert.equal(new Set(s.hung.map(o => `${o.row} ${o.col}`)).size, s.hung.length);
  for (const o of s.hung) for (const q of s.hung) { const i = (o.x - q.x) / 15, j = (o.y - q.y) / 15 - i * s.sheet.drop; assert.ok(Math.abs(i - Math.round(i)) < 1e-3 && Math.abs(j - Math.round(j)) < 1e-3, 'on one grid, each column half a sheet lower'); if (o.col === q.col && o.row < q.row) assert.ok(o.y > q.y, 'counted from below'); }
  const page = lockHtml(put.job, put.layer), note = lockNote(put.job, put.layer)!; assert.match(page, /data-lock-sheet/); assert.match(page, /data-lock-map/); assert.ok(page.includes(note.words) && note.order > s.hung.length); assert.ok(note.stones.every(x => x.name !== x.stone), 'named as in the job'); assert.deepEqual([...speak(`<div>${page}</div>`, put.job, 'es').left], [], 'all of it is in Spanish too');
});
test('No bit of vine or petal is left alone at an edge, and no piece of ground is wider than a saw table takes', () => {
  for (const { id } of LOCK_ART) for (const [w, h] of [[60, 60], [96, 60]]) {
    const wall = lockWall(id, w, h).pieces, sums = new Map<string, number>(); for (const q of wall) sums.set(q.s, (sums.get(q.s) ?? 0) + areaOf(q.p)); const ground = [...sums].sort((a, b) => b[1] - a[1])[0][0];
    const drawn = wall.filter(q => q.s !== ground).map(q => ({ q, ends: new Set(q.p.map(p => p.join())), rim: q.p.some(([x, y]) => Math.abs(Math.abs(x) - w / 2) < 1e-3 || Math.abs(Math.abs(y) - h / 2) < 1e-3) }));
    for (const a of drawn) if (a.rim && areaOf(a.q.p) < 1.5) assert.ok(drawn.some(b => b !== a && b.q.p.some(p => a.ends.has(p.join()))), `${id} ${w} x ${h}: ${a.q.s} alone near ${a.q.p[0]}`);
    assert.ok(Math.max(...wall.map(q => areaOf(q.p))) < 50, id);
  }
});
test('What is kept is what the rule draws', () => {
  const [id, look] = Object.entries(LOCK_LOOKS)[0], made = drawSheet(look)!, r3 = (n: number) => Math.round(n * 1000) / 1000;
  assert.deepEqual(lockSheet(id)!.pieces, made.pieces.map(q => ({ s: q.s, p: q.p.map(([x, y]) => [r3(x), r3(y)]) })));
});
test('An LLM that lays one is told how many sheets to order', () => {
  const job = newJob('j', 'J', 'in'); job.surfaces = [newSurface('s', 'Wall', 'wall', 1524, 2438)]; job.layers = []; const put = putArt(job, { surface: 's', design: 'lock-night' }, []);
  assert.match(artReport(put.job, put.layers[0]), /\d+ locking sheets of 15 in x 15 in: \d+ whole, \d+ cut at the edges\. Order \d+, spares included\. The installer’s package has the shop drawing/);
});
test('Another design has no sheets', () => { assert.equal(sheetsOf(madeArt('garden-rose', 40, 40)), null); });

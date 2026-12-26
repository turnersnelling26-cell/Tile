// What somebody makes decorated tile from: numbers, the map, and the sheets at true size. Put together again the tiles have to give the picture exactly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { area, bounds } from '../src/core/geometry.ts';
import type { FieldLayer, Job, Print } from '../src/core/job.ts';
import { decorated, newPrint, tileFace, type Laid } from '../src/core/prints.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { printHtml } from '../src/install/printPage.ts';
import { packageHtml } from '../src/install/package.ts';
import { linesOf, madeFor, SHEET_START, sheetLine, sheetsFor, sheetsHtml } from '../src/make/printFiles.ts';

const IN = 25.4, SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 24"><rect width="36" height="24" fill="#cde"/><circle cx="18" cy="12" r="9" fill="#b33"/></svg>';
function wall(patch: Partial<Print> = {}, field: Partial<FieldLayer> = {}): Job {
  const j = newJob('trial', 'Trial', 'in'), s = newSurface('wall', 'Wall', 'wall', 60 * IN, 40 * IN), tile = { ...newMaterial('tile'), id: 'six', name: 'White 6 x 6', size: [6 * IN, 6 * IN] as [number, number] }, w = { ...j, surfaces: [s], materials: [...j.materials, tile] };
  const l = { ...newField('field', 'Tile', 'wall', 'six', w.materials.find(m => m.type === 'grout')!.id), pattern: { type: 'grid' as const }, joint: IN / 8, edgeJoint: 0, origin: [0, 0] as [number, number], ...field } as FieldLayer, art = { id: 'a', name: 'Sun', kind: 'svg' as const, data: SVG, size: [36, 24] as [number, number], source: '', spots: [] }, next = { ...w, layers: [l], artworks: [art] } as Job;
  return { ...next, prints: [{ ...newPrint(next, art, ['field'], 'sun'), at: [9 * IN, 7 * IN], size: [36 * IN, 24 * IN], ...patch }] };
}
const put = ([a, b, c, d, e, f]: Laid, [x, y]: [number, number]): [number, number] => [a * x + c * y + e, b * x + d * y + f];

test('tiles put back in their places give the picture exactly, also turned and spread', () => {
  for (const [patch, field] of [[{}, {}], [{ turnDeg: 20 }, {}], [{ joints: 'spread' }, {}], [{}, { rotationDeg: 45 }], [{ lies: 'each', turns: [[0, 1], [3, 2]] }, {}], [{ repeat: 'half-drop', size: [10 * IN, 7 * IN] }, {}]] as [Partial<Print>, Partial<FieldLayer>][]) {
    const job = wall(patch, field), p = job.prints![0], own = decorated(job, p, job.layers[0] as FieldLayer), made = madeFor(job, p), seen = new Set<string>();
    for (const m of made) for (const { d, turn } of m.tiles) {
      const { arts, back, box } = tileFace(m.one), w = box.x1 - box.x0, spin = (q: [number, number]): [number, number] => { let [x, y] = q; const from = m.tiles.find(t => t.d === m.one)!.turn; for (let i = 0; i < (turn - from + 4) % 4; i++) [x, y] = [w - y, x]; return [x, y]; };
      const home = tileFace(d).back; assert.ok(back.length === 6); assert.equal(arts.length, d.arts.length);
      for (const q of [[0, 0], [1, 0], [0.3, 0.8]] as [number, number][]) { const was = d.arts.map(a => put(a, q)), now = arts.map(a => put(home, spin(put(a, q)))); for (const [x, y] of now) assert.ok(was.some(v => Math.hypot(v[0] - x, v[1] - y) < 0.12), `${JSON.stringify(patch)} ${m.no} ${d.piece.tile}`); }
      assert.ok(!seen.has(d.piece.tile)); seen.add(d.piece.tile);
    }
    assert.equal(seen.size, own.length, 'every tile once');
  }
});
test('numbers run from the upper left, and tiles that show the same share one', () => {
  const made = madeFor(wall(), wall().prints![0]), first = bounds([made[0].one.piece.whole]), last = bounds([made.at(-1)!.one.piece.whole]); assert.ok(first.y1 > last.y1 && first.x0 < last.x0); assert.ok(made.every(m => m.tiles.length === 1)); assert.equal(made[0].no, '01');
  const each = wall({ lies: 'each', turns: [[0, 1], [3, 2]] }), own = madeFor(each, each.prints![0]); assert.equal(own.length, 1); assert.deepEqual([...new Set(own[0].tiles.map(t => t.turn))].sort(), [0, 1, 2, 3]); assert.equal(own[0].tiles.find(t => t.d === own[0].one)!.turn, 0, 'the one to make stands upright');
});
test('sheets hold every tile at true size with its bleed, none over another or off the paper', () => {
  const job = wall(), p = job.prints![0], made = madeFor(job, p);
  for (const ask of [SHEET_START, { ...SHEET_START, paper: [330, 483] as [number, number], bleed: 3 }, { ...SHEET_START, paper: [100, 100] as [number, number] }]) {
    const s = sheetsFor(made, ask), b = ask.bleed; assert.equal(s.placed.length, made.length); assert.equal(s.grown, ask.paper[0] === 100);
    for (const page of Map.groupBy(s.placed, x => x.page).values()) { const boxes = page.map(({ at: [x, y], made: m }) => ({ x0: x - b, y0: y - m.size[1] - b, x1: x + m.size[0] + b, y1: y + b })); for (const [i, q] of boxes.entries()) { assert.ok(q.x0 >= 4.9 && q.y0 >= 4.9 && q.x1 <= s.page[0] - 4.9 && q.y1 <= s.page[1] - 8); for (const r of boxes.slice(i + 1)) assert.ok(q.x1 <= r.x0 || r.x1 <= q.x0 || q.y1 <= r.y0 || r.y1 <= q.y0); } }
  }
  const html = sheetsHtml(job, p, SHEET_START); assert.equal(html, sheetsHtml(job, p, SHEET_START), 'same input, same bytes'); assert.match(html, /Unproven/); assert.equal(html.match(/<image/g)!.length, 1, 'the picture is in it once'); assert.match(html, /@page \{ size: 279.4mm 215.9mm|@page \{ size: 215.9mm 279.4mm/);
  assert.match(sheetsHtml(job, p, { ...SHEET_START, mirror: true }), /scale\(-1 1\)/); assert.match(sheetLine(job, p, SHEET_START), /pictures for \d+ tiles, at true size/); assert.ok(area(made[0].one.piece.shape ? [made[0].one.piece.shape] : []) > 0);
});
test('a drawing can be given as outlines to trace, a photo cannot', () => {
  const a = wall().artworks![0]; assert.match(linesOf(a, 0.1)!.data, /fill:none!important/); assert.equal(linesOf({ ...a, kind: 'picture', data: 'data:image/png;base64,AA' }, 0.1), null);
});
test('the installer’s papers have the map, the way it is made and what is open', () => {
  const job = wall({ method: 'decal' }), html = printHtml(job, job.layers[0]); assert.match(html, /data-print-map/); assert.match(html, /Made as: fired-on decals/); assert.match(html, /number of the map on the back/); assert.match(html, /Unproven/); assert.ok(packageHtml(job, 'today').includes('picture on the tile'));
  assert.match(printHtml(wall(), wall().layers[0]), /How it is made is not chosen yet/); assert.equal(printHtml({ ...job, prints: undefined }, job.layers[0]), '');
});

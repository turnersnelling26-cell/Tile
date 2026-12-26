// Pictures painted or printed on tile: what falls on which tile, at the joints and round the corner, what will not look right, and that the job keeps them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { area, bounds } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Artwork, type FieldLayer, type Job } from '../src/core/job.ts';
import { sceneMark, surfaceMark } from '../src/core/marks.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { decorated, dpiOf, drawn, movePrint, fitTiles, moveTile, newPrint, printFindings, readArt, readSvg, shiftFor, tileArt, unfold, type Laid } from '../src/core/prints.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { settle } from '../src/core/through.ts';
import { rect } from '../src/core/geometry.ts';

const IN = 25.4, art = (more: Partial<Artwork> = {}): Artwork => ({ id: 'lemon', name: 'Lemon', kind: 'svg', data: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 36"><rect width="60" height="36"/></svg>', size: [60, 36], source: '', spots: [], ...more });
/** A wall of 6 x 6 in tile with 1/8 in joints, its first tile at the corner, and a picture of 60 x 36 in with its corner 12 in to the right and up. */
function wall(more: Partial<Artwork> = {}): Job {
  const job = newJob('trial', 'Trial', 'in'), s = newSurface('wall', 'Range wall', 'wall', 120 * IN, 60 * IN), tile = { ...newMaterial('tile'), id: 'six', name: 'White 6 x 6', size: [6 * IN, 6 * IN] as [number, number], color: '#f4f3ee' };
  const with_ = { ...job, surfaces: [s], materials: [...job.materials, tile] }, grout = with_.materials.find(m => m.type === 'grout')!, l = { ...newField('field', 'Tile', 'wall', 'six', grout.id), pattern: { type: 'grid' as const }, joint: IN / 8, edgeJoint: 0, origin: [0, 0] as [number, number] };
  const next = { ...with_, layers: [l], artworks: [art(more)] } as Job; return { ...next, prints: [{ ...newPrint(next, next.artworks![0], ['field'], 'mural'), at: [12 * IN, 12 * IN], size: [60 * IN, 36 * IN] }] };
}
const field = (job: Job) => job.layers[0] as FieldLayer, set = (job: Job, patch: object): Job => ({ ...job, prints: [{ ...job.prints![0], ...patch }] });
/** The share across and up of the picture that shows at a point of the wall. */
const shareAt = ([a, b, c, d, e, f]: Laid, [x, y]: [number, number]): [number, number] => { const det = a * d - b * c, u = x - e, v = y - f; return [(d * u - c * v) / det, (a * v - b * u) / det]; };
const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);

test('a mural of 60 x 36 in lies on the tile it covers, at its true size, and the grout hides what falls on a joint', () => {
  const job = wall(), own = decorated(job, job.prints![0], field(job)), reach = bounds(own.map(o => o.piece.whole));
  assert.ok(own.length >= 60 && own.length <= 77, String(own.length)); assert.ok(reach.x0 <= 12 * IN && reach.x1 >= 72 * IN && reach.y0 <= 12 * IN && reach.y1 >= 48 * IN);
  for (const { arts } of own) { assert.equal(arts.length, 1); const [u, v] = shareAt(arts[0], [42 * IN, 30 * IN]); near(u, 0.5); near(v, 0.5); }
  assert.equal(drawn(job, 'field'), drawn(readJob(writeJob(job)), 'field'), 'the same job gives the same drawing');
});
test('spread over the joints, each tile begins with what the one before it ended with', () => {
  const job = set(wall(), { joints: 'spread' }), own = decorated(job, job.prints![0], field(job)), at = (r: number, c: number) => own.find(o => o.piece.tile === `${r}:${c}`)!, a = at(4, 5), b = at(4, 6), up = at(5, 5), box = (x: typeof a) => bounds([x.piece.whole]);
  assert.ok(a && b && up); const y = (box(a).y0 + box(a).y1) / 2, x = (box(a).x0 + box(a).x1) / 2;
  near(shareAt(a.arts[0], [box(a).x1, y])[0], shareAt(b.arts[0], [box(b).x0, y])[0]); near(shareAt(a.arts[0], [x, box(a).y1])[1], shareAt(up.arts[0], [x, box(up).y0])[1]);
  const plain = wall(), p = decorated(plain, plain.prints![0], field(plain)), [c, d] = [p.find(o => o.piece.tile === '4:5')!, p.find(o => o.piece.tile === '4:6')!];
  near(shareAt(d.arts[0], [box(b).x0, y])[0] - shareAt(c.arts[0], [box(a).x1, y])[0], 1 / 8 / 60);
});
test('a pattern goes on over all of the tile without gaps: side by side, mirrored and by half', () => {
  for (const repeat of ['grid', 'mirror', 'half-drop'] as const) for (const turnDeg of [0, 30]) {
    const job = set(wall(), { repeat, size: [17 * IN, 11 * IN], turnDeg }), own = decorated(job, job.prints![0], field(job)); assert.equal(own.length, layoutSurface(job, 'wall').layers[0].pieces.length, repeat);
    for (const { piece, arts } of own) { const b = bounds([piece.shape.outer]); for (const [s, t] of [[0.03, 0.04], [0.52, 0.47], [0.96, 0.98]]) { const q: [number, number] = [b.x0 + (b.x1 - b.x0) * s, b.y0 + (b.y1 - b.y0) * t]; assert.equal(arts.filter(m => shareAt(m, q).every(v => v >= 0 && v < 1)).length, 1, `${repeat} ${turnDeg} ${q}`); } }
  }
  const job = set(wall(), { repeat: 'mirror', size: [12 * IN, 12 * IN], at: [0, 0] }), arts = decorated(job, job.prints![0], field(job)).flatMap(o => o.arts), show = (x: number) => { const m = arts.find(m => shareAt(m, [x, 10]).every(v => v >= 0 && v <= 1))!; return shareAt(m, [x, 10])[0]; };
  near(show(12 * IN - 5), show(12 * IN + 5));
});
test('one picture on every tile, turned so that four join', () => {
  const job = set(wall(), { lies: 'each', turns: [[0, 1], [3, 2]] }), own = decorated(job, job.prints![0], field(job)), of = (r: number, c: number) => own.find(o => o.piece.tile === `${r}:${c}`)!;
  assert.equal(own.length, layoutSurface(job, 'wall').layers[0].pieces.length);
  // The lower left corner of the picture: at the lower left, lower right, upper right and upper left of the four.
  const corner = (r: number, c: number) => { const o = of(r, c), b = bounds([o.piece.whole]); return [Math.round((o.arts[0][4] - b.x0) / (b.x1 - b.x0)), Math.round((o.arts[0][5] - b.y0) / (b.y1 - b.y0))]; };
  assert.deepEqual([corner(0, 0), corner(0, 1), corner(1, 1), corner(1, 0)], [[0, 0], [1, 0], [1, 1], [0, 1]]); assert.deepEqual(corner(2, 2), corner(0, 0));
});
test('it runs on round a corner, and leaves out a niche', () => {
  const base = wall(), back = base.surfaces[0], side = { ...newSurface('side', 'Side wall', 'wall', 36 * IN, 60 * IN), place: { ...back.place, x: back.place.x + 120 * IN * Math.cos(back.place.turnDeg * Math.PI / 180), y: back.place.y + 120 * IN * Math.sin(back.place.turnDeg * Math.PI / 180), turnDeg: back.place.turnDeg - 90 } };
  assert.deepEqual(unfold(back, side)?.map(v => Math.round(v)), [3048, 0]); assert.deepEqual(unfold(side, back)?.map(v => Math.round(v)), [-3048, 0]);
  const job: Job = { ...base, surfaces: [{ ...back, openings: [newOpening('niche', 'Niche', 'niche', 95 * IN, 20 * IN, 12 * IN, 12 * IN)] }, side], layers: [field(base), { ...field(base), id: 'more', surface: 'side' }], prints: [{ ...base.prints![0], layers: ['field', 'more'], at: [90 * IN, 12 * IN] }] };
  const [a, b] = [decorated(job, job.prints![0], job.layers[0] as FieldLayer), decorated(job, job.prints![0], job.layers[1] as FieldLayer)];
  near(shareAt(a[0].arts[0], [120 * IN, 30 * IN])[0], shareAt(b[0].arts[0], [0, 30 * IN])[0]); near(shareAt(b[0].arts[0], [30 * IN, 30 * IN])[0], 1);
  const hole = rect(95 * IN + 1, 20 * IN + 1, 12 * IN - 2, 12 * IN - 2); assert.ok(a.every(o => !hole.some(q => { const x = bounds([o.piece.shape.outer]); return o.piece.shape.outer.length === 4 && q[0] > x.x0 && q[0] < x.x1 && q[1] > x.y0 && q[1] < x.y1; })), 'nothing in the niche');
  assert.deepEqual(printFindings({ ...job, surfaces: [job.surfaces[0], { ...side, place: { ...side.place, x: 1e5 } }] }).map(f => f.kind), ['hidden', 'apart']);
});
test('an eye on a joint is found, and the picture or the tile moves out of the way', () => {
  // 1.4 in wide, over the joint at 30 in on the wall
  const eye: Artwork['spots'][number] = { name: 'the eye', box: [(30.5 - 0.7 - 12) / 60, 0.45, 1.4 / 60, 0.03] }, job = wall({ spots: [eye] });
  assert.deepEqual(printFindings(job).map(f => f.kind), ['joint']); assert.match(printFindings(job)[0].text, /the eye falls on a joint on Range wall/);
  const shift = shiftFor(job, job.prints![0])!; assert.equal(shift.broken, 0); assert.ok(Math.hypot(...shift.by) < 1.6 * IN, 'the least move');
  for (const next of [movePrint(job, 'mural', shift.by), moveTile(job, 'mural', shift.by)]) { assert.deepEqual(printFindings(next), []); assert.equal(shiftFor(next, next.prints![0]), null); }
  const face = wall({ spots: [{ name: 'the face', box: [0.3, 0.2, 0.4, 0.4] }] }); assert.equal(shiftFor(face, face.prints![0]), null, 'larger than a tile: no place helps');
  assert.deepEqual(printFindings(set(job, { at: [-30 * IN, 12 * IN] })).map(f => f.kind), ['cut', 'hidden']);
  assert.deepEqual(printFindings(set(wall(), { at: [500 * IN, 0] })).map(f => f.kind), ['off']); assert.deepEqual(printFindings(set(wall(), { size: [60 * IN, 60 * IN] })).map(f => f.kind), ['stretched']);
});
test('dots per inch are counted as laid', () => {
  const picture = { kind: 'picture' as const, data: 'data:image/png;base64,AAAA', size: [6000, 3600] as [number, number] }, job = wall(picture); near(dpiOf(job, job.prints![0])!, 100); assert.match(printFindings(job)[0].text, /only 100 dots per inch/);
  assert.deepEqual(printFindings(set(job, { size: [40 * IN, 24 * IN] })), []); assert.equal(dpiOf(wall(), wall().prints![0]), null);
});
test('a tile by itself shows what it shows on the wall', () => {
  const job = wall(), p = job.prints![0], own = decorated(job, p, field(job)), d = own.find(o => o.piece.tile === '4:5')!, b = bounds([d.piece.whole]), text = tileArt(job, p, d, 3), [, x, y, w, h] = /viewBox="(\S+) (\S+) (\S+) (\S+)"/.exec(text)!.map(Number);
  assert.deepEqual([x, y, w, h], [-3, -6 * IN - 3, 6 * IN + 6, 6 * IN + 6].map(v => Math.round(v * 1000) / 1000));
  const m = /<use[^>]*matrix\(([^)]*)\)/.exec(text)![1].split(' ').map(Number); near(m[4], 12 * IN - b.x0, 0.001); near(-m[5], 12 * IN - b.y0, 0.001); near(m[0], 60 * IN, 0.001); assert.equal(text, tileArt(job, p, d, 3));
});
test('pictures are read from their bytes, without where a phone was', () => {
  const png = new Uint8Array(33); png.set([0x89, 0x50, 0x4e, 0x47]); new DataView(png.buffer).setUint32(16, 640); new DataView(png.buffer).setUint32(20, 480); assert.deepEqual(readArt(png)?.size, [640, 480]);
  const exif = [...Buffer.from('Exif\0\0'), 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0, ...Buffer.from('GPS 30.26 N')], frame = [0xff, 0xc0, 0, 17, 8, 0, 200, 1, 44, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2, ...exif, ...frame, 0xff, 0xd9]), read = readArt(jpeg)!, kept = Buffer.from(read.data.split(',')[1], 'base64');
  assert.deepEqual(read.size, [200, 300], 'held upright: 300 x 200 as stored'); assert.ok(!kept.includes('GPS')); assert.deepEqual(readArt(kept)?.size, [200, 300], 'it still says how it was held');
  assert.equal(readArt(new TextEncoder().encode('hello')), null); assert.equal(readSvg('<svg><rect/></svg>'), null);
  const svg = readSvg('<?xml version="1.0"?>\n<svg width="60mm" height="36mm"><rect width="5" height="5"/></svg>')!; assert.deepEqual(svg.size, [60, 36]); assert.match(svg.data, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 60 36" width="60" height="36" preserveAspectRatio="none"><rect width="5" height="5"\/><\/svg>$/);
});
test('the job keeps them, marks see them, and they go along when the tile is laid anew', () => {
  const job = wall(), { prints: _, artworks: __, ...bare } = job, before = readJob(JSON.stringify({ ...bare, schemaVersion: 54 })); assert.equal(before.schemaVersion, SCHEMA_VERSION); assert.equal(before.prints, undefined);
  assert.deepEqual(readJob(writeJob(job)).prints, job.prints); const mark = (j: Job) => surfaceMark(j, j.surfaces[0], layoutSurface(j, 'wall'));
  assert.notEqual(mark(job), mark(bare as Job)); assert.notEqual(sceneMark(job), sceneMark(bare as Job)); const moved = movePrint(job, 'mural', [5, 0]); assert.notEqual(mark(job), mark(moved)); assert.notEqual(sceneMark(job), sceneMark(moved));
  for (const wrong of [{ artworks: [] }, { artworks: [art({ data: '<script>1</script>' })] }, { artworks: [art({ kind: 'picture', data: 'data:text/html;base64,AAAA' })] }]) assert.throws(() => readJob(JSON.stringify({ ...job, ...wrong })));
  assert.throws(() => readJob(JSON.stringify(set(job, { crop: [0.5, 0, 0.6, 1] }))), /within the picture/);
  const anew = settle(job, { ...job, layers: [{ ...field(job), id: 'other', joint: 3 }] }); assert.deepEqual(anew.prints![0].layers, ['other']); assert.equal(settle(job, { ...job, layers: [] }).prints, undefined); assert.equal(settle(job, { ...job, layers: [] }).artworks, undefined);
  assert.ok(area(layoutSurface(job, 'wall').layers[0].grouted) > 0);
});
test('a panel can end where whole tiles end, with its shape kept', () => {
  const job = set(wall(), { at: [14 * IN, 14.5 * IN] }), fit = fitTiles(job, job.prints![0])!, next = { ...job, prints: [fit.print] }, own = decorated(next, fit.print, field(next)), b = bounds(own.map(o => o.piece.whole)); assert.ok(fit.tiles < fit.was); assert.equal(own.length, fit.tiles);
  near(b.x0, fit.print.at[0]); near(b.y1, fit.print.at[1] + fit.print.size[1]); near(fit.print.size[0] / fit.print.size[1], 60 * fit.print.crop[2] / (36 * fit.print.crop[3])); assert.ok(fit.print.crop[2] * fit.print.crop[3] > 0.9);
  assert.equal(fitTiles(next, fit.print), null, 'nothing more to do'); assert.equal(fitTiles(job, { ...job.prints![0], turnDeg: 10 }), null);
});

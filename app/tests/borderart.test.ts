// Vine borders (core/borderArt.ts) and borders laid through stone_art: sound at the sizes they are laid, whole flowers, and errors that say what to do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { putArt, artList, artReport } from '../server/art.ts';
import { borderArt } from '../src/core/borderArt.ts';
import { borderDesign } from '../src/core/borderDesign.ts';
import { area, bounds } from '../src/core/geometry.ts';
import { placePanel } from '../src/core/inlay.ts';
import type { InlayDesign } from '../src/core/inlayDesign.ts';
import type { BorderLayer, Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';

const IN = 25.4, SHOP = { joint: IN / 16, minWidth: IN / 4, maxPiece: 12 * IN };
const floor = (w = 120, h = 96): Job => { const job = newJob('t', 'T', 'in'); job.surfaces = [newSurface('floor', 'Hall floor', 'floor', w * IN, h * IN)]; job.layers = [newField('f', 'Field', 'floor', 'sand-matte-12x12', 'grout-grey')]; return job; };
const wrong = (run: () => unknown, words: RegExp) => assert.throws(run, words);

for (const b of borderArt()) test(`${b.id}: repeat, corner and turn are cut without a weak piece, a hole or ground in a flower`, () => {
  assert.ok(b.corner && b.turn && b.request); borderDesign(b, 'b');
  const parts: InlayDesign[] = [b.repeat, b.corner, b.turn];
  for (const [scale, stretch] of [[1, 1], [1, 0.94], [1, 1.1], [0.75, 1]]) for (const d of parts) {
    const [w, h] = (d.canvas as { rect: [number, number] }).rect, pieces = placePanel(d, scale, stretch, SHOP, [0, 0], 0).pieces;
    assert.deepEqual(pieces.filter(p => p.weak || p.thin).map(p => `${p.id} ${p.code}`), [], `${d.id} at ${scale} x ${stretch}`);
    assert.equal(pieces.filter(p => p.code === 'Z').length, 0, `${d.id}: ground of its own looks out`);
    const share = pieces.reduce((n, p) => n + area([p.shape]), 0) / (w * h * scale ** 2 * stretch * IN * IN); assert.ok(share > 0.85 && share < 1, `${d.id}: ${share.toFixed(3)} stone`);
  }
});
test('The flower on the joint closes: what one panel ends in, the next one begins with, in the run and round both corners', () => {
  for (const b of borderArt()) {
    const cut = (d: typeof b.repeat) => placePanel(d, 1, 1, SHOP, [0, 0], 0).pieces, repeat = cut(b.repeat), corner = cut(b.corner!), turn = cut(b.turn!), w = (b.repeat.canvas as { rect: [number, number] }).rect[0] / 2 - 0.06, h = 3.94;
    const stone = (d: typeof b.repeat, pieces: typeof repeat, x: number, y: number) => { const p = pieces.find(p => { let on = false; const o = p.shape.outer.map(([a, c]) => [a / IN - x, c / IN - y]); o.forEach(([ax, ay], i) => { const [bx, by] = o[(i + 1) % o.length]; if (ay > 0 !== by > 0 && ax + (bx - ax) * -ay / (by - ay) > 0) on = !on; }); return on; }); return p && d.stones[p.code]; };
    // From the heart of the flower through both its rings to the ground and the frame, along the run (t to its left).
    for (const t of [0, 0.25, -0.25, 1, -1, 1.85, -1.85, 2.75, -2.75, 3.3, -3.3, 3.8, -3.8]) {
      const found = [stone(b.repeat, repeat, w, t), stone(b.repeat, repeat, -w, t), stone(b.corner!, corner, -h, t), stone(b.corner!, corner, -t, h), stone(b.turn!, turn, -h, t), stone(b.turn!, turn, t, -h)];
      assert.ok(found[0], `${b.id}: a joint at ${t}`); assert.equal(new Set(found).size, 1, `${b.id} at ${t}: ${found}`);
    }
    assert.equal(stone(b.repeat, repeat, w, 0), b.repeat.stones.C1, b.id);
  }
});
test('A border goes on by name, is told in repeats, and takes the place of another', () => {
  const job = floor(), list = artList(job, job.surfaces[0], 'border', []); assert.match(list, /vine-blue-court \(border, 19 x 8 in a repeat; colors [^)]*night[^)]*\)/); assert.match(list, /greek-key/);
  const one = putArt(job, { surface: 'floor', design: 'vine-ivory', as: 'border', inset: 8 * IN }, []), l = one.job.layers.at(-1) as BorderLayer;
  assert.equal(l.type, 'border'); assert.equal(l.inset, 8 * IN); assert.equal(l.width, 8 * IN); assert.equal(l.joint, IN / 16);
  // 120 - 16 = 104 in outside and 88 in between the corner blocks: 5 repeats of 17.6 in. 96 - 16 - 16 = 64 in: 3 of 21 1/3 in.
  const { plan } = layoutSurface(one.job, 'floor').layers.at(-1)!; assert.deepEqual(plan!.sides.map(s => s.repeats), [5, 3, 5, 3]);
  const said = artReport(one.job, l.id); assert.match(said, /side 1 5 of 17 19\/32 in/); assert.match(said, /Every piece can be cut/);
  const two = putArt(one.job, { surface: 'floor', design: 'greek-key', as: 'border', replace: l.id, width: 5 * IN }, []);
  assert.equal(two.job.layers.length, 2); assert.equal(two.layers[0], l.id); assert.equal((two.job.layers[1] as BorderLayer).width, 5 * IN);
});
test('A border of one’s own, level across a wall, with its middle where it was asked', () => {
  const job = floor(96, 90); job.surfaces[0].type = 'wall';
  const draw = { canvas: { rect: [6, 3] }, ground: 'W', stones: { W: 'crema', N: 'nero' }, parts: [{ t: 'disc', c: [0, 0], r: 0.8, s: 'N' }] };
  const { job: next, layers } = putArt(job, { surface: 'floor', draw, as: 'border', run: 'level', at: [0, 48 * IN] }, []), laid = layoutSurface(next, 'floor').layers.find(x => x.layer.id === layers[0])!, b = bounds(laid.pieces.map(p => p.shape.outer));
  assert.ok(Math.abs((b.y0 + b.y1) / 2 - 48 * IN) < 0.5); assert.equal(laid.plan!.sides[0].repeats, 16);
  assert.match(putArt(job, { surface: 'floor', draw, as: 'border' }, []).said.join(), /corners/);
  assert.equal(putArt(job, { surface: 'floor', draw: { ...draw, corner: [{ t: 'disc', c: [0, 0], r: 1, s: 'N' }] }, as: 'border' }, []).said.length, 0);
});
test('A level band says what slivers of tile it leaves, and where it would leave none', () => {
  const job = floor(96, 90), at = (up: number) => { const { job: next, layers } = putArt(job, { surface: 'floor', design: 'vine-ivory', as: 'border', run: 'level', at: [0, up * IN] }, []); return artReport(next, layers[0]); };
  assert.match(at(41), /left with 9 more narrow cuts than without the band\. With its middle at 41 1\/2 in \(“up”\) there would be none/);
  assert.doesNotMatch(at(41.5), /narrow cut/);
});
test('What cannot be is refused in words that say what to do', () => {
  const job = floor(), put = (a: object) => putArt(job, { surface: 'floor', ...a } as Parameters<typeof putArt>[1], []);
  wrong(() => put({ design: 'nothing', as: 'border' }), /The borders are vine-blue-court/); wrong(() => put({ design: 'vine-ivory' }), /say “as”: "border"/);
  wrong(() => put({ design: 'vine-ivory', as: 'border', at: [0, 0] }), /“inset” from it/); wrong(() => put({ design: 'vine-ivory', as: 'border', run: 'level', inset: 5 }), /“up” or “left”/);
  wrong(() => put({ design: 'tide', inset: 5 }), /for borders/); wrong(() => put({ as: 'border', draw: { ground: 'W', stones: { W: 'crema' }, parts: [] } }), /length of one repeat/);
  wrong(() => put({ as: 'border', draw: { canvas: { rect: [6, 3] }, ground: 'W', stones: { W: 'cheese' }, parts: [] } }), /no stone called cheese/); wrong(() => put({ design: 'vine-ivory', as: 'border', replace: 'f' }), /not a border/);
});

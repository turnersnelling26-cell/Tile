// The small faults of the first trial in real Claude Code (docs/REVIEWS.md, 2026-12-26, evening): each was a call that failed, or work done over.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hairTooLarge, inlayProblems, tooLarge } from '../src/core/checks.ts';
import type { InlayLayer, Job } from '../src/core/job.ts';
import { compose } from '../src/core/compose.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { mended, mends } from '../src/core/mend.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { roomTint } from '../src/view/light.ts';
import { putArt } from '../server/art.ts';

const wall = (): Job => { const job = startedJob('t', 'T', 'in'); return { ...job, surfaces: [newSurface('wall', 'Wall', 'wall', inches(60), inches(60))], layers: [] }; };
const tiles = (job: Job) => job.materials.filter(m => m.type === 'tile'), inlay = (job: Job) => job.layers.find((l): l is InlayLayer => l.type === 'inlay')!;
/** Four squares, each `n` inches wide as drawn. */
const squares = (n: number, a: string, b: string) => ({ canvas: { rect: [2 * n, 2 * n] }, ground: 'A', stones: { A: a, B: b, C: b, D: a }, parts: [[0, 0, 'B'], [-n, 0, 'C'], [-n, -n, 'D']].map(([x, y, s]) => ({ t: 'shape', p: [[x, y], [+x + n, y], [+x + n, +y + n], [x, +y + n]], s })) });

test('a new drawing takes the tile of the job by its id, beside stones of the list', () => {
  const job = wall(), [one, two] = tiles(job); assert.ok(one && two);
  const { job: next } = putArt(job, { surface: 'wall', draw: { canvas: { rect: [20, 20] }, ground: 'A', stones: { A: one.id, B: two.id, C: 'sage' }, parts: [{ t: 'disc', c: [-4, 0], r: 3, s: 'B' }, { t: 'disc', c: [4, 0], r: 3, s: 'C' }] } } as never, []);
  assert.deepEqual(inlay(next).stones.map(s => s.material), [one.id, two.id, 'stone-sage']); assert.deepEqual(next.materials.filter(m => m.id.startsWith('stone-')).map(m => m.id), ['stone-sage'], 'no stand-in is left');
  assert.throws(() => putArt(job, { surface: 'wall', draw: { ground: 'A', stones: { A: 'no-such' }, parts: [] } } as never, []), /no stone called no-such[^]*id of a tile or stone of this job/);
});

test('pieces a hair larger than their stone are named as that, and one step makes them fit', () => {
  const job = wall(), size: [number, number] = [inches(6), inches(6)], ids = tiles(job).slice(0, 2).map(m => m.id), like = { ...job, materials: job.materials.map(m => ids.includes(m.id) ? { ...m, size, grain: 'any' as const } : m) };
  const drawn = (n: number) => { const { job } = putArt(like, { surface: 'wall', draw: squares(n, ids[0], ids[1]), joint: inches(1 / 32) } as never, []); return job; }, big = (j: Job) => tooLarge(layoutSurface(j, 'wall').layers.find(l => l.layer.type === 'inlay')!.pieces);
  const hair = drawn(6.06); assert.ok(hairTooLarge(big(hair))); assert.match(inlayProblems(layoutSurface(hair, 'wall')).join(), /matter of a hair/); assert.deepEqual(mends(hair).map(m => m.kind), ['pieces']);
  const { job: next, notes } = mended(hair, ['pieces']); assert.equal(big(next).length, 0, notes.join()); assert.equal(inlay(next).scale, 1, 'the outline stays'); assert.ok(inlay(next).joint > inlay(hair).joint); assert.match(notes.join(), /joint is .* every piece fits/); assert.deepEqual(mends(next), []);
  const wide = mended(drawn(6.1), ['pieces']).job; assert.equal(big(wide).length, 0); assert.ok(inlay(wide).scale < 1, 'too much for a joint: the drawing gives way');
  const far = drawn(7); assert.ok(!hairTooLarge(big(far))); assert.match(inlayProblems(layoutSurface(far, 'wall')).join(), /Use a larger stone/); assert.deepEqual(mends(far), []);
});

test('the 3D view takes on the color of the tile, as light in a real room does', () => {
  const job = wall(), of = (color: string) => { const c = roomTint({ ...job, surfaces: job.surfaces.map(s => ({ ...s, color })) }); return [c.r, c.g, c.b]; };
  const [r, , b] = of('#e5dac7'); assert.ok(r > 1.05 && b < 0.9); for (const v of of('#808080')) assert.ok(Math.abs(v - 1) < 1e-6); const [cr, , cb] = of('#7090b0'); assert.ok(cb > cr);
});
test('a composed wall colors the room by all its tiles, dark tile hardly does, and a small splash leaves the paint white', () => {
  const job = wall(), pale = { ...tiles(job)[0], id: 'pale', color: '#e8e8e8' }, navy = { ...pale, id: 'navy', color: '#13415c' }, laid = cover({ ...job, materials: [...job.materials, pale, navy] }, job.surfaces[0], navy, { pattern: 'grid', grout: job.materials.find(m => m.type === 'grout')!.id } as never).job, blue = (j: Job, round = 0) => { const c = roomTint(j, round); return c.b / c.r; };
  assert.ok(blue(laid) < 1.5, String(blue(laid))); const composed = compose(laid, { surfaces: ['wall'], unit: 1, paint: [{ tiles: ['pale', 'navy'], tone: 'r', spread: 0 }] }).job; assert.ok(blue(composed) < 1.25 && blue(composed) > 1, String(blue(composed)));
  const beige = { ...laid, materials: laid.materials.map(m => m.id === 'navy' ? { ...m, color: '#a9c3c6' } : m) }; assert.ok(blue(beige, 34e6) < blue(beige) && blue(beige, 34e6) < 1.15);
});

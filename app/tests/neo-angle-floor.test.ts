// Stone floors for a neo-angle shower: five slopes round the drain, one of them a triangle that starts at a corner of the drain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CENTER_ART, centerArt, centerFloor, centerRules, type Face } from '../src/core/centerArt.ts';
import { area, bounds, intersect, poly, type Point } from '../src/core/geometry.ts';
import { narrowParts } from '../src/core/inlay.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { angledMiddle, buildShower, newShower } from '../src/core/shower.ts';
import { newJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { artList, putArt } from '../server/art.ts';

const pan = (w: number, d: number, side: number, front: number, corner: 'left' | 'right'): { job: Job; faces: Face[] } => {
  const job = newJob('c', 'C', 'in'), size = { width: inches(w), depth: inches(d), angled: { side: inches(side), front: inches(front) } }, m = angledMiddle(size);
  const built = buildShower({ ...newShower('in', 2), ...size, walls: { back: true, left: corner === 'left', right: corner === 'right' }, drain: { type: 'point', fromLeft: corner === 'left' ? m : inches(w) - m, fromBack: m, size: inches(4) } });
  assert.deepEqual(built.problems, []); job.surfaces = built.surfaces;
  return { job, faces: centerFloor(job, job.surfaces.find(s => s.type === 'floor')!)! };
};

test('all five slopes are found, from whichever one is asked', () => {
  const { job } = pan(38, 38, 16, 16, 'left');
  for (const s of job.surfaces.filter(s => s.type === 'floor')) { const faces = centerFloor(job, s)!; assert.equal(faces[0].surface, s); assert.equal(new Set(faces.map(f => f.surface.id)).size, 5); assert.equal(faces.filter(f => f.walled).length, 2); }
});

for (const [w, d, side, front] of [[38, 38, 16, 16], [42, 42, 17.5, 17.5], [36, 48, 20, 15], [60, 60, 25, 25]]) test(`${w} x ${d}: every piece is sound and none lies on another, with either corner`, () => {
  for (const corner of ['left', 'right'] as const) {
    const { job, faces } = pan(w, d, side, front, corner);
    for (const rule of centerRules(faces)) {
      const where = `${rule.id} ${w} x ${d}, ${corner}`, put = putArt(job, { surface: faces[0].surface.id, design: rule.id }, []);
      assert.equal(put.layers.length, 5); assert.deepEqual(readJob(writeJob(put.job)).layers, put.job.layers);
      // As far out along a valley as a row ends on one side of it, a row ends on the other side, seen in the room.
      const drawn = centerArt(rule, faces), ends = faces.map((f, k) => { const { design, center } = drawn[k], all = design.parts.flatMap(p => p.t === 'shape' ? (p.p as Point[]).map(([x, y]): Point => [center[0] + inches(x), center[1] - inches(y)]) : []); return [[1, 2], [0, 3]].map(([i, j]) => { const a = f.ring[i], b = f.ring[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return all.filter(p => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l < 0.05).map(p => toRoom(f.surface, p)); }); });
      ends.forEach(([right], i) => { const left = ends[(i + 1) % 5][1]; assert.ok(right.length >= 7, where); for (const p of right) { const off = Math.min(...left.map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))); assert.ok(off < inches(0.3), `${where}: a row ends ${(off / 25.4).toFixed(2)} in from its neighbor`); } });
      let stone = 0, points = 0;
      for (const id of put.layers) {
        const { pieces } = layoutSurface(put.job, put.job.layers.find(l => l.id === id)!.surface).layers[0];
        // No piece is thin. The point of a corner here and there is, by a few square millimetres: the shop rounds it off.
        assert.deepEqual(pieces.filter(p => p.thin), [], where);
        for (const p of pieces.filter(p => p.weak)) { points++; assert.ok(area(narrowParts([p.shape], inches(1 / 4))) < 6, `${where}: ${p.tile} is too narrow`); }
        pieces.forEach((p, i) => { stone += p.area; const b = bounds([p.shape.outer]); assert.ok(Math.max(b.x1 - b.x0, b.y1 - b.y0) < inches(5.5), `${where}: ${p.tile} too long`); for (const q of pieces.slice(i + 1)) { const c = bounds([q.shape.outer]); if (c.x0 < b.x1 && b.x0 < c.x1 && c.y0 < b.y1 && b.y0 < c.y1) assert.ok(area(intersect([p.shape], [q.shape])) < 1, `${where}: ${p.tile} on ${q.tile}`); } });
      }
      const share = stone / area(faces.map(f => poly(f.surface.outline))); assert.ok(points <= 2, `${where}: ${points} sharp corners`); assert.ok(share > 0.88 && share < 0.96, `${where}: ${share}`);
    }
  }
});

test('an assistant is offered only what can be drawn there', () => {
  const { job, faces } = pan(38, 38, 16, 16, 'right'), said = artList(job, faces[0].surface, '', []);
  assert.match(said, /all five slopes at once/); assert.match(said, /tide-pool: Pale sand/); assert.doesNotMatch(said, /corner-fronds|drain-star/);
  assert.throws(() => putArt(job, { surface: faces[0].surface.id, design: 'corner-fronds' }, []), /four slopes, and this floor has 5/); assert.equal(centerRules(faces).length, CENTER_ART.length - 2);
});

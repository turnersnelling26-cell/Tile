// The stone floor that grows out of the corner of a shower with two walls, at the sizes such showers have, with the walls at the left and at the right.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CENTER_ART, centerArt, centerFloor, growsFrom, type Face } from '../src/core/centerArt.ts';
import { area, bounds, intersect, poly, subtract, type Point } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { artList, putArt } from '../server/art.ts';

const rule = CENTER_ART.find(r => r.id === 'corner-fronds')!, IN2 = inches(1) ** 2;
const pan = (w: number, d: number, open: 'left' | 'right' | null): { job: Job; faces: Face[] } => {
  const job = newJob('c', 'C', 'in');
  job.surfaces = buildShower({ ...newShower('in', 2), width: inches(w), depth: inches(d), walls: { back: true, left: open !== 'left', right: open !== 'right' }, drain: { type: 'point', fromLeft: inches(w / 2), fromBack: inches(d / 2), size: inches(4) } }).surfaces;
  return { job, faces: centerFloor(job, job.surfaces.find(s => s.type === 'floor')!)! };
};

test('it grows from the corner where the two walls meet, and not from a curb', () => {
  for (const [open, x] of [['right', 0], ['left', inches(48)]] as const) {
    const { faces } = pan(48, 36, open), from = faces[growsFrom(faces)].surface, at = toRoom(from, from.outline[2]);
    assert.ok(Math.abs(at[0] - x) < 1 && Math.abs(at[1]) < 1, `${open} open: ${at}`);
    assert.deepEqual(faces.map(f => f.walled).sort(), [false, false, true, true]);
  }
});

for (const [w, d] of [[36, 36], [42, 42], [48, 36], [48, 48], [60, 36]]) test(`${w} x ${d}: every piece is sound, none lies on another and nothing is left bare, with either corner`, () => {
  for (const open of ['left', 'right'] as const) {
    const { job, faces } = pan(w, d, open), where = `${w} x ${d}, ${open} open`, put = putArt(job, { surface: faces[0].surface.id, design: rule.id }, []);
    assert.equal(put.layers.length, 4); assert.deepEqual(readJob(writeJob(put.job)).layers, put.job.layers);
    // The drawing: laid one after the other, each piece finds its place free, and the slope is full at the end.
    for (const { surface, design, center } of centerArt(rule, faces)) {
      let free = [poly(faces.find(f => f.surface === surface)!.ring)], twice = 0, sum = 0;
      for (const p of design.parts) { assert.equal(p.t, 'shape'); if (p.t !== 'shape') continue; const one = [poly((p.p as Point[]).map(([x, y]): Point => [center[0] + inches(x), center[1] - inches(y)]))]; sum += area(one); twice += area(one) - area(intersect(one, free)); free = subtract(free, one); }
      assert.ok(twice < 0.1 * IN2, `${where}, ${surface.name}: ${twice / IN2} sq in lie twice`); 
      // What lies nowhere twice and is as large as the slope leaves nothing of it bare. (What Clipper has left after taking off a hundred pieces is no measure: hairlines that touch can close to an area.)
      assert.ok(Math.abs(sum - twice - area([poly(faces.find(f => f.surface === surface)!.ring)])) < 0.1 * IN2, `${where}, ${surface.name}: bare`);
    }
    // The stone as it is cut.
    let stone = 0;
    for (const id of put.layers) {
      const { pieces } = layoutSurface(put.job, put.job.layers.find(l => l.id === id)!.surface).layers[0];
      assert.deepEqual(pieces.filter(p => p.weak || p.thin).map(p => p.tile), [], `${where}: weak`);
      pieces.forEach((p, i) => { stone += p.area; const b = bounds([p.shape.outer]); assert.ok(Math.max(b.x1 - b.x0, b.y1 - b.y0) < inches(5.5), `${where}: ${p.tile} is too long for the fall`); for (const q of pieces.slice(i + 1)) { const c = bounds([q.shape.outer]); if (c.x0 < b.x1 && b.x0 < c.x1 && c.y0 < b.y1 && b.y0 < c.y1) assert.ok(area(intersect([p.shape], [q.shape])) < 1, `${where}: ${p.tile} lies on ${q.tile}`); } });
    }
    const share = stone / (inches(w) * inches(d)); assert.ok(share > 0.89 && share < 0.96, `${where}: ${share}`);
  }
});

test('an assistant finds it for such a pan', () => {
  const { job, faces } = pan(42, 42, 'right'); assert.match(artList(job, faces[0].surface, 'corner', []), /corner-fronds: Long fronds/);
});

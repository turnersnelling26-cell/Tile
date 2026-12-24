// Checks the tile round the outside corners of a job as solids in the room.
import assert from 'node:assert/strict';
import type { Point } from '../src/core/geometry.ts';
import type { Job } from '../src/core/job.ts';
import { contains, layoutSurface } from '../src/core/layout.ts';
import { edgeAt, endOf, miters, outsides, trimsOf } from '../src/core/sides.ts';
import { toRoom, type Vec3 } from '../src/core/surface.ts';
import { bevel } from '../src/view/scene.ts';

/** Everything that stands on each surface, joints included, as solids to test points of the room against. */
function solids(job: Job) {
  return job.surfaces.map(s => {
    const o = toRoom(s, [0, 0]), axes = [toRoom(s, [1, 0]), toRoom(s, [0, 1]), toRoom(s, [0, 0], 1)].map(a => a.map((v, i) => v - o[i]));
    const { layers } = layoutSurface(job, s.id), trims = trimsOf(job, s).flatMap(t => t.shapes), face = Math.max(0, ...layers.map(l => l.layer.bed + l.depth));
    const parts = [...layers.flatMap(l => l.grouted.map(shape => ({ shape, low: l.layer.bed, high: l.layer.bed + l.depth }))), ...trims.map(shape => ({ shape, low: 0, high: face }))];
    const bevels = miters(job, s);
    return (p: Vec3): boolean => {
      const [u, v, h] = axes.map(a => a.reduce((t, c, i) => t + c * (p[i] - o[i]), 0));
      // What a bevel took away: a point there would be pulled back.
      if (bevels.length) { const [x, y] = bevel(bevels, face, 0, [u, v], h); if (Math.hypot(x - u, y - v) > 1e-6) return false; }
      return parts.some(({ shape, low, high }) => h > low + 0.05 && h < high - 0.05 && contains([shape.outer, ...shape.holes], [u, v]));
    };
  });
}
/** No two tiles in one place round every outside corner; and the edge of the corner, just under both faces, is filled along its middle. */
export function check(job: Job, name: string) {
  const all = solids(job), done = outsides(job).filter(c => c.square && (endOf(c) === 'miter' || edgeAt(c.one).laps !== null));
  for (const c of done) {
    const { a, b, length, inward, surface } = c.one, i = job.surfaces.indexOf(surface), j = job.surfaces.indexOf(c.other.surface), own = outsides(job).find(k => k.one.surface === c.other.surface && k.other.surface === surface)!.face;
    const at = (d: number, past: number, h: number): Vec3 => toRoom(surface, [a[0] + (b[0] - a[0]) * d / length - inward[0] * past, a[1] + (b[1] - a[1]) * d / length - inward[1] * past] as Point, h);
    for (const d of [-14, -9, -4, 1, 4, 9, 14, 0.4 * length, 0.6 * length, length - 14, length - 9, length - 4, length - 1, length + 4, length + 9]) for (let past = -14.3; past < 16; past += 1.9) for (let h = 0.3; h < 16; h += 1.7) {
      const inside = all.flatMap((has, k) => has(at(c.from + d, past, h)) ? [job.surfaces[k].name] : []);
      assert.ok(inside.length <= 1, `${name}: ${inside.join(' and ')} are in one place, ${c.one.name}, ${d.toFixed(0)} along, ${past.toFixed(1)} past, ${h.toFixed(1)} up`);
    }
    if (endOf(c) === 'miter') {
      // Both tiles come up to the bevel at every depth, and leave the edge gap between them open.
      const gap = layoutSurface(job, surface.id).layers[0].layer.edgeJoint;
      for (const part of [0.35, 0.5, 0.65]) for (const deep of [0.5, 3, 6]) assert.ok(all[i](at(c.from + part * c.length, c.over - deep - gap - 0.3, own - deep)), `${name}: ${surface.name}, ${c.one.name} stops short of its miter`);
      continue;
    }
    for (const part of [0.35, 0.5, 0.65]) assert.ok(all[i](at(c.from + part * c.length, c.over - 0.5, own - 0.5)) && !all[j](at(c.from + part * c.length, c.over - 0.5, own - 0.5)), `${name}: ${surface.name}, ${c.one.name} is open at its end`);
  }
  return done.length;
}

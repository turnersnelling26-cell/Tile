// What stands in the way of a door: a toilet or cabinet drawn right inside a doorway of the floor. The app sees no door leaf and no way it opens, so it only speaks up
// where somebody could not walk in.
import { bounds, type Point } from './geometry.ts';
import { doorsOf } from './doorways.ts';
import type { Job, Thing } from './job.ts';
import { backOf, onSurface } from './things.ts';
import { formatLength } from './units.ts';
import { toRoom } from './surface.ts';

const STANDS = new Set<Thing['kind']>(['toilet', 'basin', 'vanity', 'base-cabinets', 'tub', 'washer', 'dryer', 'range']);
/** How far into the room somebody needs to step in, and how much of a thing may reach into that (mm). Our own. */
const STEP = 600, MAY = 40;

export function inDoorway(job: Job): { text: string; surface: string }[] {
  const all = job.things.filter(t => STANDS.has(t.kind) && t.at.z < 600); if (!all.length) return [];
  return job.surfaces.filter(s => s.type === 'floor').flatMap(s => doorsOf(s).flatMap(({ side, door }) => {
    const u: Point = [(side.b[0] - side.a[0]) / side.length, (side.b[1] - side.a[1]) / side.length];
    return all.flatMap(t => {
      const back = backOf(t), at = bounds([[[0, 0], [t.size[0], 0], [t.size[0], t.size[1]], [0, t.size[1]]].map(([x, out]): Point => { const [p, q] = onSurface(s, toRoom(back, [x, 0], out)), v = [p - side.a[0], q - side.a[1]]; return [v[0] * u[0] + v[1] * u[1], v[0] * side.inward[0] + v[1] * side.inward[1]]; })]);
      const across = Math.min(at.x1, door.from + door.width) - Math.max(at.x0, door.from), deep = Math.min(at.y1, STEP) - Math.max(at.y0, 0); if (across < MAY || deep < MAY || at.y1 < 0) return [];
      return [{ text: `${t.name} stands in the way of ${door.name}: ${formatLength(across, job.units)} of the ${formatLength(door.width, job.units)} wide doorway. Move one of them, or its drain and pipes come out in the wrong place.`, surface: s.id }];
    });
  }));
}

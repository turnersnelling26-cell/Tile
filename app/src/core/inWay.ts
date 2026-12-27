// What stands in the way of a door: a toilet or cabinet drawn right inside a doorway of the floor. The app sees no door leaf and no way it opens, so it only speaks up
// where somebody could not walk in.
import { area, bounds, intersect, poly, type Box, type Point } from './geometry.ts';
import { doorsOf } from './doorways.ts';
import type { Job, Surface, Thing } from './job.ts';
import { backOf, onSurface } from './things.ts';
import { formatLength } from './units.ts';
import { tileable, toRoom } from './surface.ts';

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

/** Two things that stand on the floor in one place: a washer and a dryer added in one go without a place of their own look like one machine. Half of the smaller one on the other is ours to call that. */
export function onOneSpot(job: Job): { text: string; surface: string }[] {
  const all = job.things.filter(t => STANDS.has(t.kind) && t.at.z < 600), floor = job.surfaces.find(s => s.type === 'floor')?.id; if (all.length < 2 || !floor) return [];
  const spot = (t: Thing) => { const back = backOf(t); return poly([[0, 0], [t.size[0], 0], [t.size[0], t.size[1]], [0, t.size[1]]].map(([x, out]): Point => { const [p, q] = toRoom(back, [x, 0], out); return [p, q]; })); };
  return all.flatMap((t, i) => all.slice(i + 1).flatMap(o => t.at.z >= o.at.z + o.size[2] - 1 || o.at.z >= t.at.z + t.size[2] - 1 /* one stacked on the other */ || area(intersect([spot(t)], [spot(o)])) < 0.5 * Math.min(t.size[0] * t.size[1], o.size[0] * o.size[1]) ? [] :
    [{ text: `${t.name} and ${o.name} stand in the same place, so only one of them is seen. Move one of them.`, surface: floor }]));
}

/** Cabinets that stand on a tiled floor and have tile counted under them: where they stand on the drawing, and how much tile that is (mm, mm²). Whether tile goes under them is for the contractor to say. */
export function tiledUnder(job: Job): { thing: Thing; floor: Surface; box: Box; area: number }[] {
  const all = job.things.filter(t => t.kind === 'base-cabinets'); if (!all.length) return [];
  return job.surfaces.filter(s => s.type === 'floor' && !s.wet && job.layers.some(l => l.surface === s.id)).flatMap(s => all.flatMap(t => {
    const back = backOf(t); if (Math.abs(toRoom(back, [0, 0])[2] - s.place.z) > 300) return [];
    const ring = [[0, 0], [t.size[0], 0], [t.size[0], t.size[1]], [0, t.size[1]]].map(([x, out]): Point => { const [p, q] = onSurface(s, toRoom(back, [x, 0], out)); return [p, q]; }), under = area(intersect([poly(ring)], tileable(s))); if (under < 1e4) return [];
    return [{ thing: t, floor: s, box: bounds([ring]), area: under }];
  }));
}

/** What was put in the room to stand on a floor and stands beside every one, with where the floor nearest to it reaches (mm, in the room). */
export function besideFloors(job: Job, ids: string[]): { thing: Thing; floor: Surface; box: Box }[] {
  const floors = job.surfaces.filter(s => s.type === 'floor'); if (!floors.length) return [];
  return job.things.filter(t => ids.includes(t.id) && STANDS.has(t.kind) && t.at.z < 600).flatMap(t => {
    const back = backOf(t), own = bounds([[[0, 0], [t.size[0], 0], [t.size[0], t.size[1]], [0, t.size[1]]].map(([x, out]): Point => { const [p, q] = toRoom(back, [x, 0], out); return [p, q]; })]);
    const far = floors.map(floor => { const box = bounds([floor.outline.map((p): Point => { const [x, y] = toRoom(floor, p); return [x, y]; })]), dx = Math.max(box.x0 - own.x1, own.x0 - box.x1), dy = Math.max(box.y0 - own.y1, own.y0 - box.y1); return { thing: t, floor, box, away: Math.max(dx, dy) }; }).sort((a, b) => a.away - b.away)[0];
    return far.away > -10 ? [{ thing: far.thing, floor: far.floor, box: far.box }] : [];
  });
}

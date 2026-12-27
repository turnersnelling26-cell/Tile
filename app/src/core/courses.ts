// Rows of tile that run on round the corners of a room: laying a layer on more surfaces at the same height, and finding rows that do not meet.
import { area, bounds, intersect, subtract } from './geometry.ts';
import { isDrawing, type FieldLayer, type Job, type Layer, type Surface } from './job.ts';
import { evenly } from './mix.ts';
import { beside, LEFT_OVER, meetings, regionOf, type Meeting, type Side } from './sides.ts';
import { findSurface, tileable, toRoom } from './surface.ts';
import { formatLength, tidy } from './units.ts';

/** How much height one mm up the surface gains: 1 on a plumb wall. */
const climb = (s: Surface) => Math.sin(s.place.tiltDeg * Math.PI / 180);
/** Within about 14 degrees of plumb, and the right way up. */
export const isWall = (s: Surface): boolean => climb(s) > 0.97;
const height = (s: Surface, up: number) => toRoom(s, [0, up])[2], upTo = (s: Surface, z: number) => (z - s.place.z) / climb(s);

/** The place on one wall that is as high in the room as `up` on another. */
export const heightOn = (from: Surface, to: Surface, up: number): number => tidy(upTo(to, height(from, up)));

/** A layer as it is laid on other surfaces: over all of each, or in the middle for a drawing. From wall to wall, rows of tile and straight strips
 *  stay at the same height in the room. */
export function alsoOn(job: Job, l: Layer, targets: Surface[], idFor: (taken: string[]) => string): Layer[] {
  const from = findSurface(job, l.surface), taken = job.layers.map(x => x.id);
  return targets.map(to => {
    const id = idFor(taken), level = isWall(from) && isWall(to), same = (up: number) => heightOn(from, to, up);
    taken.push(id);
    const b = bounds([to.outline]), at = { ...l, id, surface: to.id };
    if (isDrawing(at)) return { ...at, center: [tidy((b.x0 + b.x1) / 2), tidy((b.y0 + b.y1) / 2)] } as Layer;
    if (at.type === 'field') return { ...evenly(at), region: null, origin: level ? [at.origin[0], same(at.origin[1])] : at.origin } as Layer;
    return { ...at, region: null, strip: at.strip && { ...at.strip, span: null, at: level && !at.strip.upright ? same(at.strip.at) : at.strip.at } } as Layer;
  });
}

/** The level joints of a layer on a wall: how far apart they are, and the height of one of them in the room (mm). Null when it has none. */
export function courses(job: Job, l: Layer): { pitch: number; z: number } | null {
  const s = findSurface(job, l.surface);
  if (l.type !== 'field' || l.rotationDeg % 90 || !isWall(s)) return null;
  const turn = ((l.rotationDeg / 90) % 4 + 4) % 4, m = job.materials.find(x => x.id === l.material)!, upright = turn % 2 === 1;
  if (l.pattern.type !== 'grid' && !(l.pattern.type === 'random-bond' && !upright) && !(l.pattern.type === 'running-bond' && (!upright || !(l.pattern.offset % 1)))) return null;
  return { pitch: (m.size[upright ? 0 : 1] + l.joint) * climb(s), z: height(s, l.origin[1] + (turn < 2 ? -1 : 1) * l.joint / 2) };
}

/** Rows closer than this in height (mm) are taken to meet. Our own choice. */
const MEET = 1;
export type Step = { here: FieldLayer; there: FieldLayer; /** What would bring `there` level with `here` (mm up). */ move: number };
/** The layers that show along a side, between two places on it, each with the heights in the room it reaches there and how much of the side it takes (mm). */
export function showing(job: Job, side: Side, from: number, length: number): { layer: Layer; low: number; high: number; length: number }[] {
  const out: ReturnType<typeof showing> = [];
  let left = intersect([beside(side, 0.5, 1, from, from + length)], tileable(side.surface));
  for (const layer of job.layers.filter(l => l.surface === side.surface.id).reverse()) {
    let r;
    try { r = regionOf(job, layer); } catch { continue; } // a border that cannot be laid: its own surface says why
    for (const p of r ? intersect(left, r) : left) { const z = p.outer.map(q => toRoom(side.surface, q)[2]); if (area([p]) > LEFT_OVER / 2) out.push({ layer, low: Math.min(...z), high: Math.max(...z), length: area([p]) / 0.5 }); }
    left = r ? subtract(left, r) : [];
  }
  return out;
}
/** Pairs of walls with the same rows on both sides of a corner. `move` is 0 where they meet. */
function pairs(job: Job, all: Meeting[]): Step[] {
  return all.flatMap(m => {
    if (m.length < 100 || !isWall(m.one.surface) || !isWall(m.other.surface)) return [];
    const [a, b] = [toRoom(m.one.surface, m.one.a), toRoom(m.one.surface, m.one.b)];
    if (Math.abs(b[2] - a[2]) < 0.9 * m.one.length) return []; // not an upright corner
    // The stepped side of a stair: every riser starts anew under its nosing, so rows cannot meet all of them.
    if (m.corner === 'outside' && [m.one.surface, m.other.surface].every(s => s.type === 'other') && [m.one.surface, m.other.surface].some(s => s.outline.length > 4)) return [];
    const o = m.other, from = Math.max(0, Math.min(...[m.from, m.from + m.length].map(t => { const z = a[2] + (b[2] - a[2]) * t / m.one.length, p = toRoom(o.surface, o.a)[2], q = toRoom(o.surface, o.b)[2]; return (z - p) / (q - p) * o.length; })));
    const here = showing(job, m.one, m.from, m.length), there = showing(job, o, from, m.length);
    return here.flatMap(x => there.flatMap(y => {
      const p = courses(job, x.layer), q = courses(job, y.layer);
      if (!p || !q || Math.abs(p.pitch - q.pitch) > 0.05 || Math.min(x.high, y.high) - Math.max(x.low, y.low) < Math.min(p.pitch, 100)) return [];
      const off = ((p.z - q.z) % p.pitch + p.pitch) % p.pitch, up = off > p.pitch / 2 ? off - p.pitch : off, move = Math.abs(up) > MEET ? up : 0, a = x.layer as FieldLayer, b = y.layer as FieldLayer;
      return [{ here: a, there: b, move }, { here: b, there: a, move: -move }];
    }));
  });
}

/** Rows that do not meet at the corners of a wall, in words for the user. */
export const courseProblems = (job: Job, s: Surface, all = meetings(job)): string[] => [...new Set(pairs(job, all).filter(p => p.here.surface === s.id && p.move).map(p =>
  `${p.here.name}: its rows do not meet those on ${findSurface(job, p.there.surface).name}. They are ${formatLength(Math.abs(p.move), job.units)} apart in height at the corner.`))];

/** The layers whose rows run on round the corners into those of this one, itself first: they can only be moved up or down together. `up` is how far each has to go to meet it (mm on its own wall). */
export function rowsWith(job: Job, start: Layer): { layer: Layer; up: number }[] {
  const steps = pairs(job, meetings(job)), moved = new Map<string, number>([[start.id, 0]]), queue = [start.id];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) for (const p of steps) if (p.here.id === id && !moved.has(p.there.id)) { moved.set(p.there.id, moved.get(id)! + p.move); queue.push(p.there.id); }
  return [...moved].map(([id, z]) => { const layer = job.layers.find(l => l.id === id)!, s = findSurface(job, layer.surface); return { layer, up: isWall(s) ? z / climb(s) : z }; });
}
/** The layers of the job with the rows on the walls round this one moved up or down, the shorter way, to meet its own; then those next to them, and so on. */
export function lineUp(job: Job, start: Layer): Layer[] {
  const moved = new Map(rowsWith(job, start).map(x => [x.layer.id, x.up]));
  return job.layers.map(l => { const up = moved.get(l.id); return up && l.type === 'field' ? { ...l, origin: [l.origin[0], tidy(l.origin[1] + up)] } : l; });
}
/** The layers whose rows ran on into those of this one and no longer do, now that it was moved. */
export function parted(was: Job, now: Job, id: string): Layer[] {
  const of = (job: Job) => { const l = job.layers.find(l => l.id === id); return l ? rowsWith(job, l) : []; }, met = new Set(of(was).filter(x => Math.abs(x.up) < 0.01).map(x => x.layer.id));
  return of(now).filter(x => met.has(x.layer.id) && Math.abs(x.up) >= 0.01).map(x => x.layer);
}

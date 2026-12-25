// Where tile starts on a backsplash, and on any wall with outlets.
//
// Over a counter one looks straight at the lowest row, so it is whole tile, and what is left over goes to the top. Beside an outlet the thin strip, or the L with a thin leg, breaks
// while it is cut, and moving the tile sideways by an inch often does away with it: more starts are tried there than the balanced ones.
import { allStarts, leastCut, tryAt, type Start } from './checks.ts';
import { bounds, type Point } from './geometry.ts';
import type { FieldLayer, Job, Surface } from './job.ts';
import { layerAreas } from './layout.ts';
import { cutAt, repeatOf, roomBox, startFor, type End } from './place.ts';
import { patternStart } from './starts.ts';
import { findSurface } from './surface.ts';

/** mm between the starts that are tried, about 1/16 in, because with two outlets and a range the good places are narrow, and no more than this many each way. On larger walls of small tile it would take too long. */
const STEP = 1.5875, MOST = 72, MANY = 1500;
/** A cut at the end of a wall is seen by everybody: it may not become smaller than this share of a tile to save one at an outlet. Our own choice. */
const LEAST = 1 / 3;
/** mm above the floor: a wall that begins at these heights stands on a counter. */
const COUNTER = [700, 1200];
export const onCounter = (s: Surface): boolean => s.type === 'wall' && Math.abs(s.place.tiltDeg - 90) < 5 && s.place.z >= COUNTER[0] && s.place.z <= COUNTER[1];

/** The starts of `allStarts`, and first the one for a counter or against narrow cuts at outlets where there is a better one, or for tile without straight rows the best of all its starts. */
export function startsFor(job: Job, l: FieldLayer): Start[] {
  const starts = allStarts(job, l), from = { ...l, origin: starts[0].origin }, found = patternStart({ ...job, layers: job.layers.map(x => x.id === l.id ? from : x) }, l.id, 'alone');
  if (found?.moved.length) return [tryAt(job, l)({ name: 'fewest small pieces', origin: (found.job.layers.find(x => x.id === l.id) as FieldLayer).origin }), ...starts];
  const s = findSurface(job, l.surface), r = repeatOf(job, l), b = bounds([l.region ?? s.outline]), m = job.materials.find(x => x.id === l.material)!;
  const counter = !l.region && onCounter(s), outlets = s.openings.some(o => o.type === 'outlet');
  if (!r || !counter && !(outlets && starts[0].narrow) || (b.x1 - b.x0) * (b.y1 - b.y0) / (r.step[0] * r.step[1]) > MANY) return starts;
  const box = roomBox(layerAreas(job, l.surface).get(job.layers.find(x => x.id === l.id)!)!.room); if (!box) return starts;
  const at = (name: string, origin: Point) => tryAt(job, l)({ name, origin }), cut = (origin: Point, e: End) => cutAt(repeatOf(job, { ...l, origin })!, box, e);
  const ends = (origin: Point, axis: 0 | 1) => Math.min(...(axis ? ['bottom', 'top'] : ['left', 'right']).map(e => cut(origin, e as End))) / r.tile[axis];
  let best = starts[0], stands = false;
  if (counter && r.even[1]) {
    // Not where the row at the top would be a sliver.
    const low = (o: Point) => startFor({ ...l, origin: o }, repeatOf(job, { ...l, origin: o })!, box, 1, 'first'), whole = starts.map(x => at('whole tile at the counter', low(x.origin))).sort((p, q) => p.narrow - q.narrow || q.smallest - p.smallest)[0];
    if (cut(whole.origin, 'top') >= Math.min(leastCut(job, m), r.tile[1])) { best = whole; stands = true; }
  }
  if (outlets) for (const axis of [0, 1] as const) {
    if (!r.even[axis] || !best.narrow || axis && stands) continue;
    const from = best.origin, count = Math.min(MOST, Math.floor(r.step[axis] / STEP)), least = Math.min(LEAST, ends(from, axis)), name = stands ? 'whole tile at the counter, clear of the outlets' : 'off the middle, clear of the outlets';
    // Nearest first, so that of two that are as good the wall stays closer to balanced.
    for (let i = 1; i < count && best.narrow; i++) {
      const by = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * r.step[axis] / count, origin: Point = [from[0] + (axis ? 0 : by), from[1] + (axis ? by : 0)];
      if (ends(origin, axis) < least - 0.01) continue;
      const next = at(name, origin); if (next.narrow < best.narrow && next.slivers <= best.slivers) best = next;
    }
  }
  return starts.includes(best) ? starts : [best, ...starts];
}

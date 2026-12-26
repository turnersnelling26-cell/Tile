// Tile that nobody will see: what cabinets stand before on a tiled wall. It is drawn, counted and paid for like the rest, which is right when the wall is tiled before they come, and
// money thrown away when it is not. The app cannot know, so it asks.
import { area, bounds, intersect, poly, rect } from './geometry.ts';
import type { Job, Surface, Thing } from './job.ts';
import { crossed, tileable, toRoom } from './surface.ts';
import { backOf, onSurface } from './things.ts';
import { formatArea } from './units.ts';

/** mm: how far from the board the back of a cabinet may stand and still hide the tile. mm²: less than this, about 2 sq ft, is not worth a word. Both our own choice. */
const NEAR = 80, LEAST = 186000;
const HIDES = new Set<Thing['kind']>(['base-cabinets', 'wall-cabinets']);

/** Cabinets before the tile of a wall, and how much of it each hides (mm²). */
export function hiddenTile(job: Job, s: Surface): { thing: Thing; area: number }[] {
  if (s.type === 'floor' || Math.abs(s.place.tiltDeg - 90) > 1 || !job.layers.some(l => l.surface === s.id) || crossed(job, s)) return [];
  const room = tileable(s);
  return job.things.filter(t => HIDES.has(t.kind)).flatMap(thing => {
    const at = [[0, 0], [thing.size[0], 0], [thing.size[0], thing.size[2]], [0, thing.size[2]]].map(p => onSurface(s, toRoom(backOf(thing), p as [number, number])));
    if (at.some(([, , out]) => Math.abs(out) > NEAR)) return [];
    const b = bounds([at.map(([x, y]) => [x, y] as [number, number])]), hidden = area(intersect([poly(rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0))], room));
    return hidden > LEAST ? [{ thing, area: hidden }] : [];
  });
}
export const hiddenWords = (job: Job, s: Surface): string[] => hiddenTile(job, s).map(h => `${h.thing.name} (${h.thing.id}): about ${formatArea(h.area, job.units)} of the tile lies behind, and is on the buying list and in the price. Settle whether it is wanted there; if not, end the tile a little behind the edge of the cabinets.`);

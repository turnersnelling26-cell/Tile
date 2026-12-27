// The same room added twice: two floors at one height in one place. Both would be drawn, tiled and bought.
import { area, bounds, intersect, poly, type Point } from './geometry.ts';
import type { Surface } from './job.ts';
import { toRoom } from './surface.ts';
import { formatLength, type Units } from './units.ts';

export type SameSpot = { was: Surface; made: Surface; /** Most of both lies in the same place: it is the same room again. */ whole: boolean; /** The part of the smaller one that lies on the other. */ share: number };
const AGAIN = 0.6, TOUCH = 0.02, LEVEL = 60; // our own judgment; the last in mm

const plan = (s: Surface) => poly(s.outline.map((p): Point => { const [x, y] = toRoom(s, p); return [x, y]; })), high = (s: Surface) => { const z = s.outline.map(p => toRoom(s, p)[2]); return (Math.min(...z) + Math.max(...z)) / 2; };
/** The new floor that lies most on one that was there, or null. */
export function sameSpot(before: Surface[], made: Surface[]): SameSpot | null {
  const floors = (list: Surface[]) => list.filter(s => s.type === 'floor' && Math.abs(s.place.tiltDeg) < 20).map(s => ({ s, at: plan(s), z: high(s) })), old = floors(before); let worst: SameSpot | null = null;
  for (const n of floors(made)) for (const o of old) {
    if (Math.abs(n.z - o.z) > LEVEL) continue; const both = area(intersect([n.at], [o.at])), [a, b] = [area([n.at]), area([o.at])], share = both / Math.max(1, Math.min(a, b)); if (share < TOUCH) continue;
    const hit: SameSpot = { was: o.s, made: n.s, whole: both > AGAIN * Math.max(a, b), share };
    if (!worst || (hit.whole === worst.whole ? hit.share > worst.share : hit.whole)) worst = hit;
  }
  return worst;
}
export function sameSpotWords({ was, made, whole, share }: SameSpot, units: Units): string {
  const b = bounds([was.outline]), size = `${formatLength(b.x1 - b.x0, units)} x ${formatLength(b.y1 - b.y0, units)}`, ways = `To give it another size: resize_space with {"space": "${was.id}"} and the sizes. For another room: leave “place” out and it stands beside, or give a “place” clear of it, or “behind” with a doorway of ${was.id}.`;
  return whole ? `There is a floor in that place already: ${was.id}, ${size}. Nothing was added, because two floors would lie on top of each other. ${ways}`
    : `LOOK: ${made.id} lies on ${was.id} (${Math.round(share * 100)}% of the smaller one), so tile would be laid and counted twice there. Undo it. A shower, tub or other thing in that room is added with “in”: {"floor": "${was.id}", "wall": "back"}, and the floor then ends at it. ${ways}`;
}

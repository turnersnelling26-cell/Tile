// A hood hangs higher than a backsplash ends, so a strip of bare wall stays between the two, right where one looks. Said when a hood comes in, with the call that takes the tile up to it.
import { bounds, type Point } from './geometry.ts';
import type { Job, Thing } from './job.ts';
import { toRoom } from './surface.ts';
import { backOf, onSurface } from './things.ts';
import { formatLength, tidy } from './units.ts';

/** mm: how far off the wall a hood may hang to count as on it, and how far the tile runs up behind it so that no edge shows. Our own starting values. */
const NEAR = 80, BEHIND = 25;
/** What to say of the wall under a hood, or null where the tile reaches it or none is behind it. */
export function bareUnder(job: Job, hood: Thing): string | null {
  const back = backOf(hood), len = (n: number) => formatLength(n, job.units);
  for (const s of job.surfaces) {
    if (s.type !== 'wall' && s.type !== 'panel' || Math.abs(s.place.tiltDeg - 90) > 5) continue;
    const [x0, foot, off] = onSurface(s, toRoom(back, [0, 0])), [x1] = onSurface(s, toRoom(back, [hood.size[0], 0])), b = bounds([s.outline]); if (Math.abs(off) > NEAR || x1 - x0 < hood.size[0] * 0.9 || x0 < b.x0 - 1 || x1 > b.x1 + 1) continue;
    // Where the tile ends over the middle of the hood: only for walls with a level top there.
    const ring = s.outline, mid = (x0 + x1) / 2, tops = ring.flatMap((p, i): number[] => { const q = ring[(i + 1) % ring.length]; return Math.min(p[0], q[0]) <= mid && Math.max(p[0], q[0]) >= mid && Math.abs(p[1] - q[1]) < 1 && Math.abs(p[0] - q[0]) > 1 ? [p[1]] : []; }), top = Math.max(...tops); if (!tops.length || foot - top < 5) continue;
    const square = ring.length === 4 && ring.every(p => (Math.abs(p[0] - b.x0) < 0.1 || Math.abs(p[0] - b.x1) < 0.1) && (Math.abs(p[1] - b.y0) < 0.1 || Math.abs(p[1] - b.y1) < 0.1)), [l, r, high] = [x0, x1, foot + BEHIND].map(tidy);
    const raised: Point[] = [[b.x0, b.y0], [b.x1, b.y0], ...r < b.x1 - 0.1 ? [[b.x1, b.y1], [r, b.y1]] as Point[] : [], [r, high], [l, high], ...l > b.x0 + 0.1 ? [[l, b.y1], [b.x0, b.y1]] as Point[] : []];
    return `LOOK: the tile of ${s.name} ends ${len(foot - top)} below ${hood.name}, so a strip of bare wall shows between them, and behind the hood there is no tile. ${square ? `To take the tile up to it: edit_job with {"at": "surfaces/${s.id}", "set": {"outline": ${JSON.stringify(raised)}}}, then lay_tile there again` : 'Take the tile up there, in the outline of the wall'}, or hang the hood lower if its maker allows it.`;
  }
  return null;
}

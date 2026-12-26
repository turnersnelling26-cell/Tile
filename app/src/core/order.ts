// In which order the tile of the surfaces is set. It follows from the corners: tile that runs behind goes first, and tile that stops against it or laps over
// it follows, so that it can be measured and cut to what is there. Nothing here is a rule of a maker; where the drawing leaves it open, the order is ours.
import { workGroups } from './amounts.ts';
import type { Group, Job, Surface } from './job.ts';
import { corners, edgeAt, endOf, meetings, outsides } from './sides.ts';
import { crossed, isCeiling } from './surface.ts';
import { isFoot } from './wallBase.ts';

export type Turn = { surface: Surface; /** A wall whose tile stops against the floor below is set down to its lowest row first; that row follows the floor. */ part: 'all' | 'upper' | 'lowest'; /** Surfaces set before it that its tile is cut to. */ to: Surface[]; /** Those it would be cut to, but that come later because each waits for the other. */ later: Surface[] };

/** What comes first where the corners leave it open: the inside of a niche, walls, the shower floor, the lowest row of the walls, benches and curbs, whose ends meet that row, then the rest of the room. */
const RANK: Group[] = ['niches', 'ready-niches', 'wet-walls', 'pan', 'seats', 'ready-seats', 'curb', 'dry-walls', 'floors', 'outdoors'], LOWEST = RANK.indexOf('pan') + 0.5;
/** A ceiling before the walls, whose top rows then close under it. Many setters work that way round; it is our own choice. */
const OVERHEAD = RANK.indexOf('wet-walls') - 0.5;

export function setOrder(job: Job): Turn[] {
  const live = job.surfaces.filter(s => !crossed(job, s) && job.layers.some(l => l.surface === s.id)), all = meetings(job), groups = workGroups(job).groups, up = (s: Surface) => Math.abs(s.place.tiltDeg) < 45;
  const rank = new Map(live.map(s => [s, isCeiling(s) ? OVERHEAD : Math.max(0, RANK.findIndex(g => groups.get(g)?.includes(s)))]));
  /** One goes before the other. `foot`: the lower edge of a wall on a floor. */
  const pairs: { first: Surface; then: Surface; foot: boolean }[] = [];
  for (const c of corners(job, all)) if (edgeAt(c.one).against && !edgeAt(c.other).against) pairs.push({ first: c.other.surface, then: c.one.surface, foot: c.one.surface.type === 'wall' && !c.one.opening && c.one.inward[1] > 0.9 && up(c.other.surface) });
  for (const c of outsides(job, all)) if (c.square && endOf(c) === 'over') pairs.push({ first: c.other.surface, then: c.one.surface, foot: false });
  type Node = Omit<Turn, 'to' | 'later'> & { rank: number; after: Set<Surface> };
  const footed = new Set(pairs.filter(p => p.foot).map(p => p.then)), nodes: Node[] = live.flatMap((surface): Node[] => {
    const after = (foot: boolean) => new Set(pairs.filter(p => p.then === surface && p.foot === foot && live.includes(p.first)).map(p => p.first)), at = rank.get(surface)!;
    // A wall with nothing but a base has one row, which stands on the floor.
    if (footed.has(surface) && job.layers.every(l => l.surface !== surface.id || isFoot(l))) return [{ surface, part: 'all', rank: LOWEST, after: new Set([...after(false), ...after(true)]) }];
    return footed.has(surface) ? [{ surface, part: 'upper', rank: at, after: after(false) }, { surface, part: 'lowest', rank: LOWEST, after: after(true) }] : [{ surface, part: 'all', rank: at, after: after(false) }];
  });
  // Another surface can go on as soon as the main part of a wall stands; its lowest row waits for nobody but the floor.
  const out: Turn[] = [], done = new Set<Surface>(), left = [...nodes];
  while (left.length) {
    const open = left.filter(n => n.part !== 'lowest' || done.has(n.surface)), free = open.filter(n => [...n.after].every(s => done.has(s))), next = (free.length ? free : open).reduce((a, b) => b.rank < a.rank ? b : a);
    left.splice(left.indexOf(next), 1); const known = new Set(done); if (next.part !== 'lowest') done.add(next.surface);
    out.push({ surface: next.surface, part: next.part, to: [...next.after].filter(s => known.has(s)), later: [...next.after].filter(s => !known.has(s)) });
  }
  return out;
}

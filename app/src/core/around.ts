// Every niche of a job lined up with the joints of its tile at once, so that no tile is cut at its edges: a niche that is built on site takes the nearest size whose sides lie at joints, a ready-made one moves to the nearest
// joint, since it is sold in its own size only. The tile stays where it is.
import { bounds, type Box } from './geometry.ts';
import { isWall } from './courses.ts';
import { NEARBY, readInside, resize, tileAt, toWhole } from './fitted.ts';
import type { FieldLayer, Job } from './job.ts';
import { flangeTrouble } from './niches.ts';
import { toJoint } from './openings.ts';
import { repeatOf, roomBox, startFor, toMeet } from './place.ts';
import { layerAreas } from './layout.ts';
import { roundOf } from './round.ts';
import { lowsOf } from './rows.ts';
import { meetings } from './sides.ts';
import { findSurface } from './surface.ts';
import { formatCut, tidy, type Units } from './units.ts';

/** mm: nearer than this to a joint counts as at it. */
const AT = 0.5;
export type Around = { wall: string; id: string; name: string; /** Bought ready-made, so it moves and keeps its size. */ ready: boolean; from: Box; to: Box; /** Where its side lies at a joint afterwards: tile there keeps the edge it was made with. */ sides: Beside[]; /** Where a joint ends at it in some rows of an offset pattern, and a cut in the others. */ turns: Beside[] };
type Beside = 'above' | 'below' | 'left' | 'right';

/** The job with its niches lined up with the joints as far as each allows, and which ones change. Null when none of them would. */
export function wholeAround(job: Job, only?: string[]): { job: Job; niches: Around[] } | null {
  const list = job.surfaces.filter(s => isWall(s) && (!only || only.includes(s.id))).flatMap(s => s.openings.filter(o => o.type === 'niche' && !roundOf(o) && o.outline.length === 4).map(o => ({ wall: s.id, id: o.id }))), niches: Around[] = [];
  let next = job;
  for (const { wall: w, id } of list) {
    const wall = findSurface(next, w), o = wall.openings.find(x => x.id === id)!, from = bounds([o.outline]), l = tileAt(next, wall, [(from.x0 + from.x1) / 2, (from.y0 + from.y1) / 2]);
    if (!l || l.region || readInside(next, wall, o, meetings(next)) === 'other') continue;
    try {
      const to = { ...from };
      if (o.ready) {
        // Up or down first: a level row that stops at the sill is seen before the joints at its sides, and it decides which rows lie beside them. Only for a side that whole rows end at, and
        // not where its flange would run over an edge.
        for (const axis of [1, 0] as const) {
          const by = toJoint(next, l, id, axis), [lo, hi] = axis ? ['y0', 'y1'] as const : ['x0', 'x1'] as const, on = { ...to, [lo]: tidy(to[lo] + (by ?? 0)), [hi]: tidy(to[hi] + (by ?? 0)) }; if (!by || Math.abs(by) > NEARBY.shift[axis]) continue;
          const made = resize(next, w, id, on); if (made.loose || made.unready || flangeTrouble([findSurface(made.job, w)]).length || atJoints(made.job, w, id).sides.length <= atJoints(next, w, id).sides.length) continue;
          next = made.job; Object.assign(to, on);
        }
        if (to.x0 !== from.x0 || to.y0 !== from.y0) niches.push({ wall: w, id, name: o.name, ready: true, from, to, ...atJoints(next, w, id) });
        continue;
      } else {
        // Beside several rows of an offset pattern no side can end at the joints of them all. With rows moved by half, whole and half tile then take turns, which is worth it; otherwise it is left.
        const whole = toWhole(next, l, id, NEARBY); if (!whole) continue;
        if (whole.turns && !(l.pattern.type === 'running-bond' && Math.abs(l.pattern.offset - 0.5) < 0.005)) { if (Math.round(l.rotationDeg / 90) % 2) whole.up = false; else whole.across = false; }
        for (const [lo, hi, does] of [['x0', 'x1', whole.across], ['y0', 'y1', whole.up]] as const) if (does) { to[lo] = whole.box[lo]; to[hi] = whole.box[hi]; }
      }
      if ((['x0', 'x1', 'y0', 'y1'] as const).every(k => Math.abs(to[k] - from[k]) < AT)) continue;
      const made = resize(next, w, id, to); if (made.loose || made.unready) continue;
      const is = atJoints(made.job, w, id), was = atJoints(next, w, id); if (2 * is.sides.length + is.turns.length <= 2 * was.sides.length + was.turns.length) continue;
      next = Math.abs(to.x1 - to.x0 - from.x1 + from.x0) < AT ? made.job : fewPieces(made.job, w, id); niches.push({ wall: w, id, name: o.name, ready: false, from, to, ...is });
    } catch { /* no room for it there: it stays */ }
  }
  return niches.length ? { job: next, niches } : null;
}
/** The sill and the top of a niche with their tile in the middle where one tile reaches from side to side, and in two alike where it is a little wider, so that no narrow piece is left there after its width has changed. */
function fewPieces(job: Job, w: string, id: string): Job {
  const wall = findSurface(job, w), inside = readInside(job, wall, wall.openings.find(x => x.id === id)!, meetings(job)); if (!inside || inside === 'other') return job;
  const moved = new Map<string, FieldLayer>();
  for (const role of ['sill', 'top'] as const) for (const l of job.layers) if (l.type === 'field' && !l.region && l.surface === inside.ids.get(role)) {
    const r = repeatOf(job, l), room = r?.even[0] && layerAreas(job, l.surface).get(l)?.room, b = room && roomBox(room); if (!r || !b || b.x1 - b.x0 > 2 * r.tile[0] || lowsOf(l, r, 0, b.y0, b.y1).length > 1) continue;
    moved.set(l.id, { ...l, origin: startFor(l, r, b, 0, b.x1 - b.x0 > r.tile[0] + 0.05 ? 'joint' : 'tile') });
  }
  return moved.size ? { ...job, layers: job.layers.map(l => moved.get(l.id) ?? l) } : job;
}
/** How many sides of an opening lie at a joint of the tile round it. */
export function atJoints(job: Job, w: string, id: string): Pick<Around, 'sides' | 'turns'> {
  const wall = findSurface(job, w), o = wall.openings.find(x => x.id === id)!, b = bounds([o.outline]), l = tileAt(job, wall, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2])!;
  const meet = toMeet(wall, l, layerAreas(job, w).get(l)!.room).find(m => m.opening.id === id); return meet ? sidesAt(job, l, meet.box) : { sides: [], turns: [] };
}
function sidesAt(job: Job, l: Parameters<typeof repeatOf>[1], b: Box): Pick<Around, 'sides' | 'turns'> {
  const r = repeatOf(job, l), sides: Beside[] = [], turns: Beside[] = []; if (!r) return { sides, turns };
  // Tile ends at its low sides and begins at its high ones.
  for (const [end, axis, value, tile] of [['above', 1, b.y1, 0], ['below', 1, b.y0, r.tile[1]], ['left', 0, b.x0, r.tile[0]], ['right', 0, b.x1, 0]] as const) {
    if (!r.even[axis]) continue;
    const step = r.step[axis], lows = axis ? lowsOf(l, r, axis, b.x0, b.x1) : lowsOf(l, r, axis, b.y0, b.y1);
    if (lows.some(low => { const d = (((value - low - tile) % step) + step) % step; return Math.min(d, step - d) < AT; })) (lows.length > 1 ? turns : sides).push(end);
  }
  return { sides, turns };
}

/** What changes, in words. */
export function aroundWords({ name, ready, from, to, sides, turns }: Around, units: Units): string {
  const f = (n: number) => formatCut(n, units), size = (b: Box) => `${formatCut(b.x1 - b.x0, units, false)} x ${f(b.y1 - b.y0)}`, list = (x: Beside[]) => x.join(x.length > 2 ? ', ' : ' and '), where = [sides.length === 4 ? 'at the joints all round' : sides.length > 0 && `at the joints ${list(sides)}`, turns.length > 0 && `${list(turns)} at the joint of every other row`].filter(Boolean).join(', '), moved = size0(to).every((v, i) => Math.abs(v - size0(from)[i]) < AT);
  const [dx, dy] = [to.x0 + to.x1 - from.x0 - from.x1, to.y0 + to.y1 - from.y0 - from.y1].map(d => d / 2), by = [Math.abs(dy) >= AT && `${f(Math.abs(dy))} ${dy > 0 ? 'up' : 'down'}`, Math.abs(dx) >= AT && `${f(Math.abs(dx))} to the ${dx > 0 ? 'right' : 'left'}`].filter(Boolean).join(' and ');
  return `${name}${ready ? ' (ready-made)' : ''}: ${moved ? `goes ${by}` : `${size(to)} instead of ${size(from)}${by ? `, its middle ${by}` : ''}`}, ${where}`;
}
const size0 = (b: Box) => [b.x1 - b.x0, b.y1 - b.y0];

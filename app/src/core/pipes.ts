// Where valve, shower head and spout go so that their holes suit the tile. Before the walls are closed a plumber can set a pipe a little higher or to the side, and a hole
// in the middle of a tile, or on a joint, leaves no strip beside it that breaks while it is cut. Fittings that stand over each other stay over each other.
import { tooNarrow } from './checks.ts';
import { area, bounds, intersect, poly, subtract, type Point, type Poly } from './geometry.ts';
import type { FieldLayer, Job, Surface, Thing } from './job.ts';
import { contains, layoutSurface, type Piece } from './layout.ts';
import { holeRing, roundOf } from './round.ts';
import { reshape } from './sides.ts';
import { toRoom } from './surface.ts';
import { cutHole, holeId, holeState, PIPES } from './things.ts';
import { formatLength, inches, tidy } from './units.ts';

/** mm: the furthest a pipe is moved from where it was. Our own choice: about what a valve can go up or down without being in an odd place. */
export const REACH = inches(3);
/** mm: fittings this close to one upright line stand over each other. */
const LINE = 4;
type Pipe = { t: Thing; at: Point; d: number; square?: true };
export type PipeMove = { thing: string; name: string; /** To the right and up on the wall (mm). */ by: Point };
export type Piped = { job: Job; moved: PipeMove[]; /** Pieces too narrow to cut beside the holes that were looked at, before and after. */ was: number; now: number };

/** The fittings of a wall whose holes are cut where they stand. */
const pipesOn = (job: Job, s: Surface): Pipe[] => job.things.flatMap(t => {
  const p = PIPES[t.kind], o = s.openings.find(o => o.id === holeId(t)), r = o && roundOf(o);
  return p && p.out === undefined && r && holeState(job, t) === 'here' ? [{ t, ...r }] : [];
});

/** Moves the pipes in the walls, or only those of the things named, the shortest way to where their holes leave the fewest narrow pieces. Null when no hole leaves one, or nothing within reach is better. */
export function pipesToTile(start: Job, only?: ReadonlySet<string>): Piped | null {
  let job = start, was = 0, now = 0; const moved: PipeMove[] = [];
  for (const { id } of start.surfaces) {
    const s = job.surfaces.find(s => s.id === id)!, all = pipesOn(job, s), pipes = all.filter(p => !only || only.has(p.t.id));
    if (!pipes.length || !job.layers.some(l => l.surface === id && l.type === 'field')) continue;
    // The wall as it would be tiled without these holes. What is narrow there is not the fault of a pipe.
    const mine = new Set(pipes.map(p => holeId(p.t))), bare = reshape(s, { openings: s.openings.filter(o => !mine.has(o.id)) }), without = { ...job, surfaces: job.surfaces.map(x => x === s ? bare : x) };
    const tiles = layoutSurface(without, id).layers.flatMap(({ layer, pieces }) => layer.type === 'field' ? pieces.map(p => ({ p, layer, box: bounds([p.shape.outer]), whole: bounds([p.whole]) })) : []);
    const known = new Map<Piece, boolean>(), narrow = (layer: FieldLayer, p: Piece) => known.get(p) ?? known.set(p, tooNarrow(without, layer, p)).get(p)!;
    /** How many pieces a hole there leaves too narrow; Infinity where it cannot be. */
    const cost = ([x, y]: Point, { d, square }: Pipe): number => {
      const shape = square && { square }, hole = poly(holeRing({ at: [x, y], d, ...shape })), inside = (p: Point) => contains([bare.outline], p);
      if (![[x - d, y], [x + d, y], [x, y - d], [x, y + d]].every(p => inside(p as Point)) || bare.openings.some(o => area(intersect([hole], [poly(o.outline)])) > 0)) return Infinity;
      let n = 0;
      for (const { p, layer, box } of tiles) {
        const r = d / 2 + layer.edgeJoint;
        if (box.x0 > x + r || box.x1 < x - r || box.y0 > y + r || box.y1 < y - r || narrow(layer, p)) continue;
        const left: Poly[] = subtract([p.shape], [poly(holeRing({ at: [x, y], d: 2 * r, ...shape }))]);
        if (Math.abs(area(left) - area([p.shape])) > 0.5) n += left.filter(shape => tooNarrow(without, layer, { ...p, shape, cut: true, area: area([shape]) })).length;
      }
      return n;
    };
    /** Distances to the middle and to the joints of the tile round a place, one way; staying is the first. */
    const steps = ({ at }: Pipe, axis: 0 | 1): number[] => {
      const fine = job.units === 'in' ? inches(1 / 8) : 1; // as a plumber reads a tape
      const out = new Set([0]);
      for (const { whole: w, layer } of tiles) {
        if (w.x0 > at[0] + REACH || w.x1 < at[0] - REACH || w.y0 > at[1] + REACH || w.y1 < at[1] - REACH) continue;
        const [lo, hi] = axis ? [w.y0, w.y1] : [w.x0, w.x1];
        for (const to of [(lo + hi) / 2, lo - layer.joint / 2, hi + layer.joint / 2]) if (Math.abs(to - at[axis]) <= REACH) out.add(+(Math.round((to - at[axis]) / fine) * fine).toFixed(4));
      }
      return [...out].sort((a, b) => Math.abs(a) - Math.abs(b));
    };
    for (const line of lines(pipes)) {
      const before = line.reduce((n, p) => n + cost(p.at, p), 0); was += before;
      if (!before) continue;
      let best = { n: before, far: 0, by: line.map((): Point => [0, 0]) };
      // Side to side they move together, and not at all where one that stays stands over or under them; up and down each finds its own place.
      const held = all.some(p => !pipes.includes(p) && Math.abs(p.at[0] - line[0].at[0]) < LINE);
      for (const dx of held ? [0] : new Set(line.flatMap(p => steps(p, 0)))) {
        const own = line.map(p => steps(p, 1).reduce<{ n: number; dy: number }>((b, dy) => { if (!b.n) return b; const n = cost([p.at[0] + dx, p.at[1] + dy], p); return n < b.n ? { n, dy } : b; }, { n: Infinity, dy: 0 }));
        const n = own.reduce((t, o) => t + o.n, 0), far = own.reduce((t, o) => t + Math.hypot(dx, o.dy), 0);
        if (n < best.n || n === best.n && n < before && far < best.far - 0.1) best = { n, far, by: own.map(o => [dx, o.dy]) };
      }
      now += best.n;
      if (best.n >= before) continue;
      line.forEach((p, i) => {
        const [dx, dy] = best.by[i]; if (!dx && !dy) return;
        const o = toRoom(s, [0, 0]), to = toRoom(s, [dx, dy]), t: Thing = { ...p.t, at: { x: tidy(p.t.at.x + to[0] - o[0]), y: tidy(p.t.at.y + to[1] - o[1]), z: tidy(p.t.at.z + to[2] - o[2]) } };
        job = { ...job, things: job.things.map(x => x.id === t.id ? t : x) }; job = { ...job, surfaces: cutHole(job, t) }; moved.push({ thing: t.id, name: t.name, by: [dx, dy] });
      });
    }
  }
  return moved.length ? { job, moved, was, now } : null;
}
/** Fittings that stand over each other, together. */
function lines(pipes: Pipe[]): Pipe[][] {
  const out: Pipe[][] = [];
  for (const p of [...pipes].sort((a, b) => a.at[0] - b.at[0])) { const last = out.at(-1); last && p.at[0] - last[0].at[0] < LINE ? last.push(p) : out.push([p]); }
  return out;
}
/** "Shower valve 1 1/2 in to the right and 2 in up". */
export const pipeWords = (job: Job, moved: PipeMove[]): string => moved.map(({ name, by: [x, y] }) => `${name} ${[x && `${formatLength(Math.abs(x), job.units)} to the ${x > 0 ? 'right' : 'left'}`, y && `${formatLength(Math.abs(y), job.units)} ${y > 0 ? 'up' : 'down'}`].filter(Boolean).join(' and ')}`).join('; ');

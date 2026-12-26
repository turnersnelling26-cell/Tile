// Turns the measurements of a shower into ordinary surfaces: sloped pan, walls, curb, bench and niches. Nothing remembers
// that they came from here, so each can be corrected afterwards to what was really built.
//
// Worked out in the shower's own directions: x runs right along the back wall, y runs towards it, so the shower lies between
// y = -depth and y = 0. z is up from the pan's edge at the entrance. All sizes are to the faces the tile is set on.
import { builder, type Place, type Recess } from './build.ts';
import { overhead, type Ceiling } from './ceiling.ts';
import type { Job, Surface } from './job.ts';
import { rect, type Point } from './geometry.ts';
import { newId } from './job.ts';
import { flangeTrouble } from './niches.ts';
import { newOpening } from './starter.ts';
import { surfaceProblems } from './surface.ts';
import { inches, tidy, type Units } from './units.ts';

export type Side = 'back' | 'front' | 'left' | 'right';
export type Wall = Exclude<Side, 'front'>;
/** `across` is from the left end of that wall, seen from inside; `up` is from the entrance edge of the pan. */
export type Niche = Recess & { wall: Wall };
export type Shower = {
  name: string; place: Place;
  /** Inside the walls and the curb. `height` is the top of the wall tile. */
  width: number; depth: number; height: number;
  walls: Record<Wall, boolean>;
  /** How much the floor drops towards the drain, in percent. The curb, bench and niche sills drain into the shower at the same fall. */
  fall: number;
  drain: { type: 'linear'; along: Side; length: number; width: number } | { type: 'point'; /** Middle, from the left wall and from the back wall. */ fromLeft: number; fromBack: number; size: number };
  /** `round`: it also runs along a side that has no wall, as in a corner shower with glass on two sides. */
  curb: { height: number; width: number; round?: { left?: boolean; right?: boolean } } | null;
  bench: { along: Wall; depth: number; height: number } | null;
  niches: Niche[];
  /** Tiled too: then `height` is that of its low side, and the walls go up to it. */ ceiling?: Ceiling | null;
  /** With `depth` 0 the tile stops at them. Their sills fall into the shower. */ windows?: Niche[];
};

export const newShower = (units: Units, fall: number): Shower => {
  const n = (inch: number, mm: number) => units === 'in' ? inches(inch) : mm;
  return {
    name: 'Shower', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, width: n(60, 1500), depth: n(36, 900), height: n(84, 2100),
    walls: { back: true, left: true, right: true }, fall,
    drain: { type: 'linear', along: 'back', length: n(60, 1500), width: n(2.5, 65) },
    curb: { height: n(4, 100), width: n(5, 125) }, bench: null, niches: [],
  };
};

export type Built = { surfaces: Surface[]; /** Why it cannot be built as entered. */ problems: string[]; /** Things to know about it. */ notes: string[]; /** Least and most fall of the pan, in percent. */ falls: [number, number] };

/** How wide the curb is along the open sides it runs round to (mm), 0 where it does not. Along a side that has the bench there is none: the bench closes the floor there. */
export const curbRound = (s: Pick<Shower, 'curb' | 'walls' | 'bench'>): { left: number; right: number } => { const at = (w: 'left' | 'right') => s.curb && s.bench?.along !== w && !s.walls[w] && s.curb.round?.[w] ? s.curb.width : 0; return { left: at('left'), right: at('right') }; };

/** `taken` holds the ids of surfaces already in the job. */
export function buildShower(s: Shower, taken: string[] = []): Built {
  const problems: string[] = [], notes: string[] = [], k = s.fall / 100, { width: W, depth: D, height: H, bench, curb, drain } = s;
  const { surfaces, put, upright, sloped, inside, niche } = builder(s.name, s.place, taken, true);

  const sizes = [W, D, H, ...(curb ? [curb.height, curb.width] : []), ...(bench ? [bench.depth, bench.height] : []), ...(drain.type === 'linear' ? [drain.length, drain.width] : [drain.size]), ...s.niches.flatMap(n => [n.width, n.height, n.depth]), ...(s.windows ?? []).flatMap(n => [n.width, n.height])];
  if (sizes.some(n => !(n > 0))) return { surfaces: [], problems: ['Every size must be more than zero.'], notes, falls: [0, 0] };

  // The pan is what the bench leaves of the floor.
  const x0 = bench?.along === 'left' ? bench.depth : 0, x1 = bench?.along === 'right' ? W - bench.depth : W, y0 = -D, y1 = bench?.along === 'back' ? -bench.depth : 0;
  if (x1 - x0 < 1 || y1 - y0 < 1) return { surfaces: [], problems: ['The bench leaves no floor.'], notes, falls: [0, 0] };
  const corners: Point[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  /** Height of the pan at its edges, with the highest part of the entrance at 0. */
  let pan: (p: Point) => number, falls: [number, number] = [s.fall, s.fall];
  if (drain.type === 'linear') {
    const { along } = drain, across = along === 'back' || along === 'front', edge = across ? x1 - x0 : y1 - y0;
    const rise = ([x, y]: Point) => k * { back: y1 - y, front: y - y0, left: x - x0, right: x1 - x }[along], entrance = Math.max(rise([x0, y0]), rise([x1, y0]));
    pan = p => rise(p) - entrance;
    // The corner that is at the left end of the low edge when looking up the slope.
    const [corner, turnDeg]: [Point, number] = { back: [[x1, y1], 180], front: [[x0, y0], 0], left: [[x0, y1], -90], right: [[x1, y0], 90] }[along] as [Point, number];
    const floor = sloped('floor', 'floor', corners, [...corner, pan(corner)], turnDeg, k), length = Math.min(drain.length, edge);
    floor.openings = [newOpening('drain', 'Linear drain', 'drain', tidy((edge - length) / 2), 0, tidy(length), drain.width)];
    if (drain.length > edge + 0.01) problems.push('The drain is longer than the side of the floor it is on.');
    if (edge - length > 1) notes.push('The drain stops short of the walls. The floor beside its ends is level along the wall, so plan how water gets from there to the drain.');
    if (!across && !curb) notes.push('The floor falls sideways, so without a curb its entrance edge is not level.');
    if (along === 'front' && !curb) notes.push('The drain is at an open entrance: check that water cannot run past it.');
  } else {
    const h = drain.size / 2, cx = drain.fromLeft, cy = -drain.fromBack, runs = { back: y1 - cy - h, front: cy - h - y0, left: cx - h - x0, right: x1 - cx - h };
    if (Object.values(runs).some(r => r < 1)) return { surfaces: [], problems: ['The drain is not inside the floor.'], notes, falls: [0, 0] };
    // The edge is level all round, so the longest side has the fall entered and the others are steeper. Each side is flat, and
    // they meet in folds from the corners of the floor to the corners of the drain.
    const drop = k * Math.max(...Object.values(runs)), steep = Object.values(runs).map(r => drop / r * 100);
    pan = () => 0;
    falls = [Math.min(...steep), Math.max(...steep)];
    const [a, b, c, d]: Point[] = [[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]], [A, B, C, E] = corners;
    sloped('floor, back', 'floor', [d, c, C, E], [...d, -drop], 0, drop / runs.back);
    sloped('floor, right', 'floor', [c, b, B, C], [...c, -drop], -90, drop / runs.right);
    sloped('floor, front', 'floor', [b, a, A, B], [...b, -drop], 180, drop / runs.front);
    sloped('floor, left', 'floor', [a, d, E, A], [...a, -drop], 90, drop / runs.left);
    put('drain', 'other', [...a, -drop], 0, 0, rect(0, 0, drain.size, drain.size)).openings = [newOpening('drain', 'Drain', 'drain', 0, 0, drain.size, drain.size)];
    if (falls[1] > falls[0] + 0.05) notes.push(`The edge of the floor is level all round, so the side nearest the drain is the steepest, at ${falls[1].toFixed(1)}%.`);
  }

  const seat = bench ? [bench.height, bench.height + k * bench.depth] : [0, 0], lip = curb ? [curb.height, curb.height + k * curb.width] : [0, 0], out = curb?.width ?? 0, { left: oL, right: oR } = curbRound(s);
  if (bench && curb && bench.height <= lip[1]) problems.push('The bench must be higher than the curb.');
  if (H <= Math.max(seat[1], lip[1])) problems.push('The walls must be higher than the curb and the bench.');

  // The ceiling comes before the walls, so that its tile runs behind and their top rows are cut to it. It ends over the outside of the curb, as they do.
  const over = s.ceiling ? overhead(s.ceiling, { x0: -oL, x1: W + oR, y0: -D - out, y1: 0 }, H) : null, top = over?.at ?? (() => H);
  if (over?.problems.length) problems.push(...over.problems); else if (over) { over.add(put); notes.push(...over.notes); }

  // Walls stand on whatever is in front of them: the curb, the pan or the bench.
  const at = (x: number, y: number): Point => [x, pan([x, y])], side = (x: number, y: number): Point => [y + D + out, pan([x, y])];
  const wallOf = new Map<Wall, Surface>();
  if (s.walls.back) wallOf.set('back', upright('back wall', 'wall', [-oL, 0], 0,
    // Past the shower it stands on the ends of the curb.
    [...(oL ? [[0, lip[1]], [oL, lip[0]]] as Point[] : []), ...(bench?.along === 'back' ? [[0, seat[1]], [W, seat[1]]] as Point[]
      : [...(x0 ? [[0, seat[1]], [x0, seat[0]]] as Point[] : []), at(x0, y1), at(x1, y1), ...(x1 < W ? [[x1, seat[0]], [W, seat[1]]] as Point[] : [])]).map(([u, z]): Point => [u + oL, z]), ...(oR ? [[oL + W, lip[0]], [oL + W + oR, lip[1]]] as Point[] : [])], [[0, top(-oL, 0)], [oL + W + oR, top(W + oR, 0)]]));
  for (const w of ['left', 'right'] as const) {
    if (!s.walls[w]) continue;
    const x = w === 'left' ? 0 : W;
    // From the entrance to the back; the right wall is seen the other way round.
    const profile: Point[] = [...(curb ? [[0, lip[1]], [out, lip[0]]] as Point[] : []),
      ...(bench?.along === w ? [[out, seat[1]], [out + D, seat[1]]] as Point[] : [side(x, y0), side(x, y1), ...(bench?.along === 'back' ? [[out + D + y1, seat[0]], [out + D, seat[1]]] as Point[] : [])])];
    const long = D + out, flip = (p: Point[]) => w === 'left' ? p : p.map(([u, z]): Point => [long - u, z]).reverse();
    wallOf.set(w, upright(`${w} wall`, 'wall', w === 'left' ? [0, -D - out] : [W, 0], w === 'left' ? 90 : -90, flip(profile), flip([[0, top(x, -D - out)], [long, top(x, 0)]])));
  }
  if (oL || oR) notes.push('The curb runs on along the open side, mitered at the corner. Glass that turns a corner is made to measure and is not in the catalog.');
  if (curb) {
    const open = (['left', 'right'] as const).filter(w => !s.walls[w] && !(w === 'left' ? oL : oR));
    if (open.length) notes.push(`The ${open.join(' and the ')} side has neither a wall nor a curb${open.some(w => bench?.along === w) ? ', because the bench is in the way of one' : ''}. If the wall of the room closes it, tile that wall too; if not, water runs out there.`);
    upright('curb, inside', 'other', [x1, y0], 180, [[0, pan([x1, y0])], [x1 - x0, pan([x0, y0])]], [[0, lip[0]], [x1 - x0, lip[0]]]);
    sloped('curb, top', 'other', [[W, -D], [0, -D], [-oL, -D - out], [W + oR, -D - out]], [W, -D, lip[0]], 180, k); // mitered where it turns a corner
    upright('curb, outside', 'other', [-oL, -D - out], 0, [[0, 0], [oL + W + oR, 0]], [[0, lip[1]], [oL + W + oR, lip[1]]], false);
    if (oR) {
      upright('curb right, inside', 'other', [W, y1], -90, [[0, pan([W, y1])], [y1 - y0, pan([W, -D])]], [[0, lip[0]], [y1 - y0, lip[0]]]); // a bench along the back wall stands on the floor before the rest of it
      sloped('curb right, top', 'other', [[W, 0], [W, -D], [W + oR, -D - out], [W + oR, 0]], [W, 0, lip[0]], -90, k);
      upright('curb right, outside', 'other', [W + oR, -D - out], 90, [[0, 0], [D + out, 0]], [[0, lip[1]], [D + out, lip[1]]], false);
    }
    if (oL) {
      upright('curb left, inside', 'other', [0, -D], 90, [[0, pan([0, -D])], [y1 - y0, pan([0, y1])]], [[0, lip[0]], [y1 - y0, lip[0]]]);
      sloped('curb left, top', 'other', [[0, -D], [0, 0], [-oL, 0], [-oL, -D - out]], [0, -D, lip[0]], 90, k);
      upright('curb left, outside', 'other', [-oL, 0], -90, [[0, 0], [D + out, 0]], [[0, lip[1]], [D + out, lip[1]]], false);
    }
  }
  if (bench) {
    const { along, depth: d } = bench, high = seat[0];
    if (along === 'back') {
      sloped('bench seat', 'other', [[0, -d], [W, -d], [W, 0], [0, 0]], [0, -d, high], 0, k);
      upright('bench front', 'other', [0, -d], 0, [at(0, -d), at(W, -d)], [[0, high], [W, high]]);
      // An end that no wall closes shows above the curb beside it.
      const end = (w: string) => oL && oR ? `bench end, ${w}` : 'bench end';
      if (oR) upright(end('right'), 'other', [W, -d], 90, [[0, lip[0]], [d, lip[0]]], [[0, high], [d, seat[1]]]);
      if (oL) upright(end('left'), 'other', [0, 0], -90, [[0, lip[0]], [d, lip[0]]], [[0, seat[1]], [d, high]]);
    } else {
      const left = along === 'left', x = left ? d : W - d, plan: Point[] = left ? [[d, -D], [d, 0], [0, 0], [0, -D]] : [[W - d, 0], [W - d, -D], [W, -D], [W, 0]];
      sloped('bench seat', 'other', plan, left ? [d, -D, high] : [W - d, 0, high], left ? 90 : -90, k);
      const near = pan([x, -D]), far = pan([x, 0]);
      upright('bench front', 'other', [x, left ? -D : 0], left ? 90 : -90, left ? [[0, near], [D, far]] : [[0, far], [D, near]], [[0, high], [D, high]]);
      // Its end shows at the entrance, above the curb if there is one.
      upright('bench end', 'other', [left ? 0 : W - d, -D], 0, [[0, lip[0]], [d, lip[0]]], left ? [[0, seat[1]], [d, high]] : [[0, high], [d, seat[1]]]);
    }
  }

  const along = (n: Niche): Niche => n.wall === 'back' ? { ...n, across: n.across + oL } : n; // measured from inside the shower, not from the end of a wall that stands on the curb
  const startOf = { back: [-oL, 0], left: [0, -D - out], right: [W, 0] } as Record<Wall, Point>, turnOf = { back: 0, left: 90, right: -90 };
  s.windows?.map(along).forEach((n, i) => {
    const wall = wallOf.get(n.wall), name = s.windows!.length > 1 ? `window ${i + 1}` : 'window';
    if (!wall) { problems.push(`There is no ${n.wall} wall for the ${name}.`); return; }
    if (k * n.depth >= n.height) { problems.push(`The ${name} is too low for its sill to slope.`); return; }
    wall.openings = [...wall.openings, newOpening(newId('window', wall.openings.map(o => o.id)), `W${name.slice(1)}`, 'window', tidy(n.across), tidy(n.up - (wall.place.z - s.place.z)), n.width, n.height)];
    if (n.depth > 0) inside(name, startOf[n.wall], turnOf[n.wall], n, k, { back: false, sill: true });
  });
  s.niches.map(along).forEach((n, i) => {
    const wall = wallOf.get(n.wall), name = s.niches.length > 1 ? `niche ${i + 1}` : 'niche', rise = k * n.depth;
    if (!wall) { problems.push(`There is no ${n.wall} wall for the ${name}.`); return; }
    if (rise >= n.height) { problems.push(`The ${name} is too low for its sill to slope.`); return; }
    niche(wall, startOf[n.wall], turnOf[n.wall], n, name, `Niche ${i + 1}`, k);
  });
  problems.push(...flangeTrouble([...wallOf.values()]));
  for (const x of surfaces) problems.push(...surfaceProblems(x).map(p => `${x.name}: ${p}`));
  return { surfaces, problems, notes, falls };
}

/** How much a surface drops over its own slope, in percent of the level distance. Null when it is not a floor or close to one. */
export const fallOf = (s: Surface): number | null => Math.abs(s.place.tiltDeg) < 45 ? Math.tan(Math.abs(s.place.tiltDeg) * Math.PI / 180) * 100 : null;

/** Wet floors that are too level, by the limit the user set. */
export function tooLevel(job: Job, s: Surface): string | null {
  const fall = fallOf(s);
  if (!s.wet || s.type !== 'floor' || fall === null || fall >= job.rules.minFall - 0.005) return null;
  return `This wet floor falls ${fall.toFixed(1)}%. Your limit is ${job.rules.minFall}% towards the drain.`;
}

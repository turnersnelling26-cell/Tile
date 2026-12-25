// Movement joints through the tile: how wide they have to be, where they fall in the pattern, and how the tile moves apart at them.
//
// A joint that lies at the edge of a row of tile is an open joint: the tile beyond it is laid further on by what the joint is wider than the grout, as a setter
// does it. One that lies anywhere else, or in a pattern without straight rows, is cut through the tile.
import { bounds, poly, subtract, type Box } from './geometry.ts';
import type { FieldLayer, Job, MovementJoint, Surface } from './job.ts';
import { repeatOf, type Repeat } from './rows.ts';
import { movementArea } from './surface.ts';
import { formatLength, inches, tidy } from './units.ts';

/** What the trade press says of TCNA EJ171, which itself was not read: TileLetter, May 2023 (widths, spacing) and July 2022 (joints of the slab). Read on 2026-12-25. */
export const MOVEMENT_SOURCE = {
  widths: 'TileLetter, “The critical importance of movement joints in tile work”, May 2023, https://www.tileletter.com/the-critical-importance-of-movement-joints-in-tile-work/',
  slab: 'TileLetter, “Movement joints”, July 2022, https://www.tileletter.com/movement-joints/',
  sealant: 'https://tcnatile.com/resource-center/faq/materials/',
} as const;
export const MOVEMENT_WORDS = 'Widths and spacing are quoted from method EJ171 of the TCNA Handbook by TileLetter (May 2023), not read in the Handbook itself. Where joints go is for the designer or engineer of the job to settle, not for the setter alone, and not for this app.';
/** mm. Outdoors 3/8 in for joints up to 8 ft apart and 1/2 in up to 12 ft, more with a wide swing of temperature; indoors 1/4 in is preferred and 1/8 in the least. */
export const WIDTHS = { near: inches(96), narrow: inches(3 / 8), wide: inches(1 / 2), indoors: inches(1 / 4), least: inches(1 / 8), swing: 100, per: 15, more: inches(1 / 16) } as const;
/** The width a joint should have. `apart`: how far the joints are from each other (mm); `swing`: how much warmer the face of the tile gets in summer than in winter (°F), if known. */
export const widthFor = (s: Surface, apart: number, swing = 0): number => !s.outdoors ? WIDTHS.indoors : (apart <= WIDTHS.near + 1 ? WIDTHS.narrow : WIDTHS.wide) + Math.max(0, Math.ceil((swing - WIDTHS.swing) / WIDTHS.per - 1e-9)) * WIDTHS.more;

/** mm: a joint this close to the edge of the tile lies at it. */
const AT = 0.3;
const axisOf = (runs: MovementJoint['runs']): 0 | 1 => runs === 'up' ? 0 : 1;
/** Shares of a tile by which rows are moved, where a joint between two tiles can be found: every row, or every other one in half bond. Null along rows of uneven length. */
function phases(l: FieldLayer, r: Repeat, axis: 0 | 1): number[] | null {
  if (!r.even[axis]) return null;
  const along = (Math.round(l.rotationDeg / 90) % 2 === 0) === (axis === 0), half = l.pattern.type === 'running-bond' && along && Math.abs(l.pattern.offset % 1 - 0.5) < 0.005;
  return half ? [0, 0.5] : [0];
}
type Way = { joints: MovementJoint[]; /** Those that lie at an edge of the rows. */ open: Set<string>; /** Where the tile is moved apart, by axis: beyond `at`, away from the start, by this much (mm, below zero to the left or down). */ steps: [Step[], Step[]] };
type Step = { at: number; by: number };
/** Follows the joints outwards from the tile at the starting point. Those that `move` allows are put at the nearest edge of a row, one after the other. */
function follow(job: Job, l: FieldLayer, joints: MovementJoint[], move: (j: MovementJoint) => boolean): Way {
  const r = repeatOf(job, l), out = [...joints], open = new Set<string>(), steps: Way['steps'] = [[], []];
  if (r) for (const axis of [0, 1] as const) {
    const rows = phases(l, r, axis), start = r.low[axis] + r.tile[axis] / 2;
    if (rows) for (const way of [1, -1] as const) {
      let by = 0, last = start;
      for (const j of joints.filter(j => axisOf(j.runs) === axis && (j.at >= start ? 1 : -1) === way).sort((a, b) => way * (a.at - b.at))) {
        const want = j.at - way * j.width / 2, base = (way > 0 ? r.low[axis] + r.tile[axis] : r.low[axis]) + by, step = r.step[axis];
        const edges = rows.map(p => { let e = base + p * step + Math.round((want - base - p * step) / step) * step; while (way * (e - last) < 1) e += way * step; return e; });
        const edge = edges.sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0], at = move(j) ? tidy(edge + way * j.width / 2) : j.at;
        if (Math.abs(at - way * j.width / 2 - edge) > AT) continue;
        if (at !== j.at) out[out.indexOf(j)] = { ...j, at };
        open.add(j.id); last = at + way * j.width / 2;
        if (j.width > l.joint + 0.05) { by += way * (j.width - l.joint); steps[axis].push({ at, by }); }
      }
    }
  }
  return { joints: out, open, steps };
}

/** The tile that joints go by: the field that lies behind the others. */
export const leadOf = (job: Job, s: Surface): FieldLayer | undefined => { const own = job.layers.filter((l): l is FieldLayer => l.surface === s.id && l.type === 'field'); return own.find(l => !l.region) ?? own[0]; };
/** The joints at the edges of the rows: the tile is moved apart there and not cut, or in half bond only every other row is. */
export const openJoints = (job: Job, s: Surface, joints = s.movementJoints): Set<string> => { const l = leadOf(job, s); return l ? follow(job, l, joints, () => false).open : new Set(); };
/** Joints put at the nearest edges of the rows. Unchanged for patterns without straight rows. */
export const seated = (job: Job, s: Surface, joints: MovementJoint[], move: (j: MovementJoint) => boolean = () => true): MovementJoint[] => { const l = leadOf(job, s); return l ? follow(job, l, joints, move).joints : joints; };

/** A strip of the surface where tile lies as laid from the start, moved by `by` (mm). */
export type Bay = { from: number; to: number; by: number };
/** The strips between joints where the tile is moved apart, side to side and up. Null when it is nowhere. */
export function baysOf(job: Job, l: FieldLayer): [Bay[], Bay[]] | null {
  const s = job.surfaces.find(x => x.id === l.surface)!;
  if (!s.movementJoints.length) return null;
  const { steps } = follow(job, l, s.movementJoints, () => false);
  if (!steps[0].length && !steps[1].length) return null;
  const b = bounds([s.outline]), MARGIN = 1000; // tile may run on past the outline in an outside corner
  return steps.map((own, axis) => {
    const from = (axis ? b.y0 : b.x0) - MARGIN, to = (axis ? b.y1 : b.x1) + MARGIN, stops = [...own].sort((p, q) => p.at - q.at), line = [from, ...stops.map(x => x.at), to];
    // Right of the start a strip is moved by the joint before it, left of it by the joint after it.
    return line.slice(1).map((end, i): Bay => ({ from: line[i], to: end, by: i > 0 && stops[i - 1].by > 0 ? stops[i - 1].by : i < stops.length && stops[i].by < 0 ? stops[i].by : 0 }));
  }) as [Bay[], Bay[]];
}
/** A box as the pattern sees it, without what the joints move the tile apart, so that the cuts at its ends can be worked out from the start. */
export function closedUp(job: Job, l: FieldLayer, b: Box): Box {
  const bays = baysOf(job, l), by = (axis: 0 | 1, v: number) => bays![axis].find(x => v <= x.to)?.by ?? 0;
  return bays ? { x0: b.x0 - by(0, b.x0), y0: b.y0 - by(1, b.y0), x1: b.x1 - by(0, b.x1), y1: b.y1 - by(1, b.y1) } : b;
}

/** Joints that lay at the rows of the tile go along when the tile is moved, unless they were changed too. */
export function jointsAlong(before: Job, after: Job): Job {
  if (before.layers === after.layers && before.materials === after.materials) return after;
  let moved = false;
  const surfaces = after.surfaces.map(s => {
    const old = s.movementJoints.length ? before.surfaces.find(x => x.id === s.id) : undefined;
    if (!old || JSON.stringify(old.movementJoints) !== JSON.stringify(s.movementJoints) || JSON.stringify(leadOf(before, old)) === JSON.stringify(leadOf(after, s))) return s;
    const was = openJoints(before, old), now = seated(after, s, s.movementJoints, j => was.has(j.id) && !(j.slab && Math.abs(j.slab.at - j.at) < 0.5));
    if (now.every((j, i) => j.at === s.movementJoints[i].at)) return s;
    moved = true; return { ...s, movementJoints: now };
  });
  return moved ? { ...after, surfaces } : after;
}

/** The longest side of tile without a joint in each direction (mm), between the joints and the ends of the surface. */
export function longest(s: Surface): [number, number] {
  const parts = subtract([poly(s.outline)], movementArea(s)).map(p => bounds([p.outer]));
  return [Math.max(0, ...parts.map(b => b.x1 - b.x0)), Math.max(0, ...parts.map(b => b.y1 - b.y0))];
}
/** What is wrong with the joints themselves, in words: too narrow, a profile that does not fit the tile, moved off a joint of the slab. */
export function jointProblems(job: Job, s: Surface): string[] {
  const out: string[] = [], len = (n: number) => formatLength(n, job.units), l = leadOf(job, s), tile = l && job.materials.find(m => m.id === l.material);
  if (!s.movementJoints.length) return out;
  const thin = Math.min(...s.movementJoints.map(j => j.width)), need = s.outdoors ? widthFor(s, Math.max(...longest(s))) : WIDTHS.least;
  if (thin < need - 0.2) out.push(s.outdoors ? `A movement joint is ${len(thin)} wide. Outdoors at least ${len(WIDTHS.narrow)} is asked for where joints are up to ${len(WIDTHS.near)} apart, and ${len(WIDTHS.wide)} up to ${len(WIDTHS.near * 1.5)}.` : `A movement joint is ${len(thin)} wide. The least is ${len(WIDTHS.least)}, and ${len(WIDTHS.indoors)} is better.`);
  const off = s.movementJoints.filter(j => j.slab && Math.abs(j.slab.at - j.at) > j.width / 2 + 0.5);
  if (off.some(j => j.slab!.moves)) out.push('A joint where the slab moves is not carried through the tile. The movement joint has to lie right over it: no membrane bridges it.');
  for (const id of new Set(s.movementJoints.flatMap(j => j.profile ?? []))) {
    const m = job.materials.find(x => x.id === id);
    if (m && tile && m.thickness && (m.thickness < tile.thickness - 0.35 || m.thickness > tile.thickness + 3.25)) out.push(`${m.name} is ${len(m.thickness)} high, and the tile ${len(tile.thickness)} thick. Choose the height that fits.`);
  }
  return out;
}

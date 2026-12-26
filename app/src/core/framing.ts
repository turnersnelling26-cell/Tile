// The framing behind the boards: studs as the board sheets have them, the openings to leave for niches, and where solid wood has to stand for the valve, the
// shower head and the glass. Only what follows from the drawing: how a wall is framed, and whether it carries the house, is for a carpenter and the code.
import { workGroups, type Work } from './amounts.ts';
import { cornerGlass } from './curbs.ts';
import { BAR_WOOD, grabBars } from './blocking.ts';
import { bases, boardThick, GLASS, type Base } from './base.ts';
import { boardPlans } from './boards.ts';
import { bounds, type Box, type Point } from './geometry.ts';
import { madeGlass, type GlassOpening } from './glassOrder.ts';
import type { Job, Surface } from './job.ts';
import { flangeSize } from './niches.ts';
import { roundOf } from './round.ts';
import { toRoom } from './surface.ts';
import { backOf, onSurface } from './things.ts';
import { inches } from './units.ts';

/** Real width of a 2x stud (mm). */
export const STUD = inches(1.5);
/** Solid wood behind the edge of a door or pane, across and upright: a 2 x 6 on the flat. Our own starting value. */
export const GLASS_WOOD = inches(5.5);
export type Gap = { name: string; /** Between the framing, from the left and lower corner of the wall (mm). */ box: Box; /** Clear depth it needs behind the face of the studs; null for a ready one. */ deep: number | null; ready: boolean; /** Studs that would stand in it. */ cut: number[] };
export type Block = { name: string; kind: 'valve' | 'pipe' | 'glass' | 'seam' | 'bar'; /** For a pipe its middle, for the others the middle of the wood. */ at: Point; /** The wood behind it. */ box: Box; /** A stud that stands where the pipe comes. */ clash: number | null };
export type FramedWall = { surface: Surface; box: Box; /** Its top from left to right, as the drawing has it: the top plate follows a sloped ceiling. */ top: Point[]; /** Middles of the studs. */ studs: number[]; ends: number[]; gaps: Gap[]; blocks: Block[]; /** How far the bottom of the drawing is over the subfloor (mm): 0 where it is measured from there and between the bare studs; null when it is not known. */ lift: number | null };

/** The top of a wall whose upper edge is one sloped line, as under a ceiling that falls to one side; level at the top of the box for any other, also one with steps in it. */
function topOf(s: Surface, box: Box): Point[] {
  const level: Point[] = [[box.x0, box.y1], [box.x1, box.y1]], b = bounds([s.outline]), end = (x: number) => Math.max(...s.outline.filter(p => Math.abs(p[0] - x) < 1).map(p => p[1])), [l, r] = [end(b.x0), end(b.x1)], at = (x: number) => l + (r - l) * (x - b.x0) / (b.x1 - b.x0);
  if (Math.abs(l - r) < 1 || s.outline.some(([x, y]) => y > at(x) + 1) || !s.outline.some((p, i) => { const q = s.outline[(i + 1) % s.outline.length]; return Math.abs(p[0] - q[0]) > b.x1 - b.x0 - 2 && [p, q].every(v => Math.abs(v[1] - at(v[0])) < 1); })) return level;
  return [[box.x0, at(box.x0)], [box.x1, at(box.x1)]];
}
/** How high the framing of a wall goes, this far along it. */
export const topAt = ({ top: [a, b] }: Pick<FramedWall, 'top'>, x: number): number => a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);

/** Glass that was typed in for a glass shop and not drawn. */
const typedGlass = (job: Job): GlassOpening[] => job.glass?.length && !job.things.some(t => GLASS.has(t.kind)) ? madeGlass(job) : [];
/** The wood it needs in one wall, from what the glass stands on, or from the top of a bench it is cut out round, up to its top; up to the top of the wall while its height is open. */
function typedBlocks(o: GlassOpening, s: Surface, box: Box): Block[] {
  return (['left', 'right'] as const).flatMap((e): Block[] => {
    const end = o.ends[e], w = end.wood; if (!w || end.wall?.id !== s.id) return [];
    const b = bounds([s.outline]), q = bounds([o.surface.outline]), at = w.at ?? 0, u = w.from === 'left' ? b.x0 + at : b.x1 - at, [, v] = onSurface(s, o.tub ? o.mid : toRoom(o.surface, [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2])), low = Math.max(v + (end.notch?.high ?? 0), box.y0), top = o.height.mm === null ? box.y1 : Math.min(box.y1, v + o.height.mm), half = GLASS_WOOD / 2, m = Math.min(Math.max(u, box.x0 + half), box.x1 - half);
    return top - low < 1 ? [] : [{ name: o.name, kind: 'glass', at: [u, (low + top) / 2], box: { x0: m - half, x1: m + half, y0: low, y1: top }, clash: null }];
  });
}

/** The walls whose boards go on studs. */
export function framing(job: Job, w: Work = workGroups(job), floors: Base[] = bases(job, w)): FramedWall[] {
  const typed = typedGlass(job), b = boardThick(job), niches = w.groups.get('niches') ?? [], base = floors[0], pans = w.groups.get('pan') ?? [], lowest = Math.min(...pans.flatMap(s => s.outline.map(p => toRoom(s, p)[2])));
  return boardPlans(job, w).flatMap(p => p.surfaces).filter(x => x.studs.length && x.surface.type === 'wall').map(({ surface: s, studs, loose, frame: box, first }): FramedWall => {
    const facing = (t: { turnDeg: number }) => Math.abs(((t.turnDeg - s.place.turnDeg) % 360 + 540) % 360 - 180) < 1;
    const gaps = s.openings.filter(o => o.type === 'niche').map((o): Gap => {
      const q = bounds([o.outline]), mid: Point = [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2];
      if (o.ready) { const [wide, high] = flangeSize(o.ready), g = { x0: mid[0] - wide / 2, x1: mid[0] + wide / 2, y0: mid[1] - high / 2, y1: mid[1] + high / 2 }; return { name: o.name, box: g, deep: null, ready: true, cut: studs.filter(x => x > q.x0 - STUD / 2 && x < q.x1 + STUD / 2) }; }
      // Board lines all sides and the back; the drawing is to its face, and so is the depth. The wall's own board stands before the studs.
      const back = niches.map(n => ({ n, at: onSurface(s, toRoom(n, [(bounds([n.outline]).x0 + bounds([n.outline]).x1) / 2, (bounds([n.outline]).y0 + bounds([n.outline]).y1) / 2])) })).find(({ n, at }) => Math.abs(n.place.tiltDeg - 90) < 1 && facing(n.place) && at[2] < -5 && at[0] > q.x0 && at[0] < q.x1 && at[1] > q.y0 - 5 && at[1] < q.y1 + 5), g = { x0: q.x0 - b, x1: q.x1 + b, y0: q.y0 - b, y1: q.y1 + b };
      return { name: o.name, box: g, deep: back ? -back.at[2] : null, ready: false, cut: studs.filter(x => x > g.x0 - STUD / 2 + 1 && x < g.x1 + STUD / 2 - 1) };
    });
    const between = (x: number): [number, number] => [Math.max(box.x0, ...studs.filter(v => v <= x)), Math.min(box.x1, ...studs.filter(v => v > x))];
    const pipes = s.openings.flatMap((o): Block[] => { const r = roundOf(o); if (o.type !== 'pipe' || !r) return []; const [l, h] = between(r.at[0]), high = inches(5.5), near = studs.find(v => Math.abs(v - r.at[0]) < STUD / 2 + r.d / 2); return [{ name: o.name, kind: r.d > 65 ? 'valve' : 'pipe', at: r.at, box: { x0: l + (l > box.x0 ? STUD / 2 : STUD), x1: h - (h < box.x1 ? STUD / 2 : STUD), y0: r.at[1] - high / 2, y1: r.at[1] + high / 2 }, clash: near ?? null }]; });
    const panes = job.things.filter(t => GLASS.has(t.kind)).flatMap((t): Block[] => [0, t.size[0]].flatMap((x): Block[] => {
      const back = backOf(t), [u, v, off] = onSurface(s, toRoom(back, [x, 0], t.size[1] / 2)); // the end of a pane stands before the finished wall
      if (off < -inches(1) || off > inches(4) || u < box.x0 - 5 || u > box.x1 + 5) return [];
      const top = Math.min(box.y1, v + t.size[2]), half = GLASS_WOOD / 2, m = Math.min(Math.max(u, box.x0 + half), box.x1 - half);
      return [{ name: t.name, kind: 'glass', at: [u, (Math.max(v, box.y0) + top) / 2], box: { x0: m - half, x1: m + half, y0: Math.max(v, box.y0), y1: top }, clash: null }];
    }));
    const bars = grabBars(job).filter(g => g.surface.id === s.id).map((g): Block => ({ name: g.thing.name, kind: 'bar', at: g.at, box: { x0: Math.max(box.x0, g.ends[0] - BAR_WOOD.past), x1: Math.min(box.x1, g.ends[1] + BAR_WOOD.past), y0: g.at[1] - BAR_WOOD.high / 2, y1: g.at[1] + BAR_WOOD.high / 2 }, clash: null }));
    const seams = loose.filter(l => Math.abs(l.a[0] - l.b[0]) < 1).map((l): Block => ({ name: 'Seam of the boards', kind: 'seam', at: [l.a[0], (l.a[1] + l.b[1]) / 2], box: { x0: l.a[0] - STUD, x1: l.a[0] + STUD, y0: Math.min(l.a[1], l.b[1]), y1: Math.max(l.a[1], l.b[1]) }, clash: null }));
    const foot = toRoom(s, [0, box.y0])[2], lift = first !== null ? 0 : base?.low != null && floors.length === 1 ? foot - (lowest - base.low) : null;
    return { surface: s, box, top: topOf(s, box), studs, ends: [box.x0 + STUD / 2, box.x1 - STUD / 2], gaps, blocks: [...pipes, ...bars, ...panes, ...typed.flatMap(o => typedBlocks(o, s, box)), ...seams], lift };
  });
}

/** What does not work out, or has to be settled before a wall is closed. */
export function framingPoints(job: Job, walls: FramedWall[], len: (mm: number) => string): string[] {
  const out: string[] = [];
  for (const x of walls) {
    for (const g of x.gaps) if (g.cut.length) out.push(`${x.surface.name}: ${g.name} takes the place of ${g.cut.length === 1 ? 'a stud' : `${g.cut.length} studs`}. Frame a header over it and a sill under it between full studs. If the wall carries load, a carpenter or engineer has to say how.`);
    for (const g of x.gaps) if (!g.ready) for (const [side, room] of [['left', g.box.x0 - Math.max(...x.studs.filter(s => s < g.box.x0), x.box.x0 + STUD / 2) - STUD / 2], ['right', Math.min(...x.studs.filter(s => s > g.box.x1), x.box.x1 - STUD / 2) - STUD / 2 - g.box.x1]] as const) if (room > 1.5 && room < STUD - 1) out.push(`${x.surface.name}: only ${len(room)} is left between the stud and the ${side} side of ${g.name}. Pack the stud out to there.`);
    for (const g of x.gaps) if (g.deep !== null && g.deep > inches(3.5) + 1) out.push(`${x.surface.name}: ${g.name} needs ${len(g.deep)} behind the face of the studs, more than a 2 x 4 stud has. Use deeper studs, or fur the wall out.`);
    for (const g of x.gaps) if (!g.ready && g.deep !== null) out.push(`${x.surface.name}: nothing stands behind the back board of ${g.name}. Settle what its screws hold in, such as strips of wood along its edges, before the boards go in.`);
    for (const b of x.blocks) if (b.clash !== null) out.push(`${x.surface.name}: a stud stands where ${b.name} comes, ${len(b.clash - x.box.x0)} from the left. Move the stud, or the pipe.`);
  }
  const typed = typedGlass(job);
  for (const o of typed) if (o.height.mm === null && Object.values(o.ends).some(e => e.wood)) out.push(`${o.name}: the height of the glass is not decided, so its wood is drawn up to the top of the wall.`);
  if (!job.things.some(t => GLASS.has(t.kind)) && !typed.length && walls.length) { const held = [...new Set(cornerGlass(workGroups(job)).flatMap(g => g.walls.map(s => s.name)))]; out.push(held.length ? `The glass round the corner is not in the drawing. It ends at ${held.join(' and ')}, over the middle of the curb: put its wood in there now.` : 'No glass is in the drawing. If a door or pane comes later, its wood has to go in now.'); }
  return out;
}

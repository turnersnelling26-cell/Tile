// Backer board laid out sheet by sheet: which piece goes where on every wall and floor, how the pieces are cut from the fewest sheets, and where the screws
// go. Worked out from the drawing each time, like the tile. The rules are the makers' own; what a maker does not say is marked as our starting value.
import { area, bounds, intersect, offset, poly, rect, subtract, type Box, type Point, type Poly, type Ring } from './geometry.ts';
import type { Counts, Group, Job, Opening, Part, Surface } from './job.ts';
import { inGroups, type Work } from './amounts.ts';
import { boardsFirst, boardThick, type Reach } from './base.ts';
import { roundOf } from './round.ts';
import { isCeiling, tileable } from './surface.ts';
import { inches } from './units.ts';

/** What a maker asks of its board, in inches, read from its instructions on 2026-12-24. */
export type BoardRule = {
  /** Farthest that screws may be apart on walls and on floors. */ wall: number; floor: number;
  /** Widest stud spacing for the thickness used here, middle to middle. */ studs?: number;
  /** Left open between boards. */ gap: number; /** Between the lowest board of a wall and the floor, tub or pan. */ low: number; /** Round the edge of a floor. */ edge: number;
  /** Least distance between the seams of two rows on a floor. */ stagger: number;
  /** From a screw to the edge of its board, and to its corners. */ fromEdge: number; fromCorner: number;
  /** Farthest that screws may be apart on a ceiling, with where it was read; left out where no page of the maker was read that says so. */ overhead?: { every: number; says: string };
  /** Where the spacing of screws was read. */ says: string; /** Where the layout was read, and what in it is ours. */ layout: string;
};
export const BOARD_RULES: Record<string, BoardRule> = {
  'schluter-kerdi-board': { wall: 12, floor: 12, studs: 16, gap: 0, low: 0, edge: 0, stagger: 16, fromEdge: 0.5, fromCorner: 2, overhead: { every: 6, says: 'Schluter’s Shower System Installation Handbook (page 22) allows at most 6 in on ceilings, and the screws must carry the board, mortar and tile.' }, says: 'Schluter’s Shower System Installation Handbook (04/2026, page 22) allows at most 12 in on walls. A washer on a seam holds both boards.', layout: 'Schluter’s rules for gaps were not read. Boards are drawn edge to edge. Screws are drawn at least 1/2 in from the edge, which is our starting value.' },
  'laticrete-hydro-ban-board': { wall: 12, floor: 12, studs: 16, gap: 0, low: 0, edge: 0, stagger: 16, fromEdge: 0.5, fromCorner: 2, overhead: { every: 6, says: 'LATICRETE data sheet DS-40-0926 (pages 2 and 4): 6 in on ceilings, here always with its tab washers; framing at most 16 in apart, all edges of the board held up, and the finished ceiling at most 7.5 lb per sq ft.' }, says: 'LATICRETE data sheet DS-40 (page 3): 12 in, heads flush, no washers on walls.', layout: 'LATICRETE data sheet DS-40-0926: a bead of sealant on the tub or pan before the first board; a gap over 1/8 in is filled first; floor boards staggered, with a screw on both sides of a seam. By how much they are staggered, and how far screws stay from the edge, are our starting values.' },
  'usg-durock': { wall: 8, floor: 8, studs: 16, gap: 0, low: 0.25, edge: 0.25, stagger: 16, fromEdge: 0.375, fromCorner: 2, overhead: { every: 6, says: 'USG Durock system guide SA321624 (06/2023, pages 2 and 11): 6 in on ceilings, joists at most 16 in apart, the long side of the board across them, its ends on framing, and the ceiling at most 7.5 lb per sq ft.' }, says: 'USG installation guide CB237EG (pages 4 and 5): 8 in on walls and floors.', layout: 'USG guide CB237EG (10-19): edges close but not forced together; 1/4 in above the tub or pan; 1/4 in from the walls on a floor; floor joints staggered at least 16 in, never four corners together, and at least 8 in from the joints of the subfloor. Screws 3/8 to 5/8 in from the edge (USG screw sheet). The distance from corners is our starting value.' },
  'custom-wonderboard-lite': { wall: 8, floor: 6, studs: 16, gap: 0.125, low: 0.125, edge: 0.125, stagger: 16, fromEdge: 0.5, fromCorner: 2, says: 'Custom data sheet TDS-266 (page 2): 8 in on walls, 4 to 6 in on floors.', layout: 'Custom data sheet TDS-266 (January 2023): 1/8 to 3/16 in at all joints and corners; joints staggered from row to row on walls and floors, and not over the joints of the subfloor; screws 1/2 to 1 in from the edge; studs at most 16 in apart. By how much joints are staggered, and the distance from corners, are our starting values.' },
  'hardie-backer': { wall: 8, floor: 8, studs: 16, gap: 0.125, low: 0.25, edge: 0.125, stagger: 16, fromEdge: 0.375, fromCorner: 2, says: 'James Hardie guide HB1710 (pages 1 and 2): at most 8 in on walls and floors.', layout: 'James Hardie installation guide: upright or level; edges along the framing on a stud; 1/4 in above the floor, tub or pan; on floors 1/8 in between boards and from walls and cabinets, joints staggered, never four corners together, and not over the joints of the subfloor; screws 3/8 in from edges and 2 in from corners. The 1/8 in between boards on walls and the 16 in of stagger are our starting values.' },
  'jm-goboard': { wall: 6, floor: 6, studs: 16, gap: 0.125, low: 0.125, edge: 0.125, stagger: 16, fromEdge: 0.5, fromCorner: 2, overhead: { every: 6, says: 'Johns Manville sheet GB-107 (2/18) has one rule for walls and ceilings, at most 8 in. Drawn at the 6 in of its step-by-step guide.' }, says: 'Johns Manville step-by-step guide (2016, page 5): at most 6 in on walls, 1/2 to 1 in from the edge. Its spacing on floors was not read, so the same is used.', layout: 'Johns Manville step-by-step guide (2016, pages 3, 5 and 7): 1/8 in between boards and at floors and walls, filled with polyurethane sealant or with mortar and mesh tape; joints not over those of the subfloor. By how much they are staggered is our starting value.' },
};
BOARD_RULES['hardie-backer-hydrodefense'] = { ...BOARD_RULES['hardie-backer'], says: 'James Hardie guide HB1908 (03/20): at most 8 in on walls and floors.', layout: BOARD_RULES['hardie-backer'].layout.replace('installation guide', 'guide HB1908 (03/20)') };
/** For a board whose instructions were not read. */
const PLAIN: BoardRule = { wall: 8, floor: 8, gap: 0.125, low: 0.25, edge: 0.125, stagger: 16, fromEdge: 0.5, fromCorner: 2, says: '', layout: 'The instructions of this board were not read. Every gap and distance here is our starting value: check them with the maker.' };
export const ruleOf = (product: string): BoardRule => BOARD_RULES[product] ?? PLAIN;
/** How far apart screws are on a ceiling (in), and why. */
export const overheadOf = (r: BoardRule): { every: number; says: string } => r.overhead ?? { every: r.wall, says: 'How far apart its screws may be on a ceiling is not known: ask the maker. They are drawn as on walls, our own starting value.' };

export type Way = 'across' | 'up';
/** On a ceiling the long side of a sheet always lies across the joists, so which way the sheets run and which way the joists do is one choice. */
export type Joists = Way;
/** Something cut out of a board: its place from the left and bottom edge of the piece (mm). For a round hole that of its middle, with its diameter. */
export type CutOut = { name: string; left: number; bottom: number; width: number; height: number; round: boolean; /** It lies at the edge of the piece, so it is a notch. */ notch: boolean };
export type BoardPiece = { /** B1, B2 ... through the whole job, in the order they go up. */ label: string; surface: Surface; shape: Poly; box: Box; /** Width and height as it stands. */ size: Point; cutOuts: CutOut[]; screws: Point[];
  /** A whole sheet, nothing cut off. */ whole: boolean; /** It has a side that is not square to the others, so its size is that of the rectangle round it. */ skew: boolean; /** Narrower than is easy to hold with screws. */ thin: boolean };
export type Seam = { a: Point; b: Point };
export type BoardSurface = { surface: Surface; /** What the boards cover: the surface, or more where they run down behind the base and into a corner. */ outline: Ring; /** From where studs, seams and heights are measured: the surface, or between the bare studs and from the subfloor. */ frame: Box; /** Runs into the corner behind its neighbors' boards. Null where the wall is not built before the base. */ first: boolean | null; floor: boolean; way: Way; pieces: BoardPiece[]; /** Middles of the studs, from the left of the surface; empty on floors. Of a ceiling its joists: from the left where they run up the drawing, from the bottom where they run across it. */ studs: number[]; /** How the joists of a ceiling run in its drawing, null on walls and floors. */ joists: Joists | null; seams: Seam[]; /** Upright seams that no stud is behind: they need blocking. */ loose: Seam[]; seamLength: number };
/** A sheet as it is cut, lying with its long side across. `turned`: the piece lies on its side. */
export type BoardSheet = { pieces: { piece: BoardPiece; at: Box; turned: boolean }[]; /** Offcuts worth keeping. */ left: Box[] };
export type BoardPlan = { part: Part; product: string; rule: BoardRule; /** Short and long side (mm). */ sheet: Point; surfaces: BoardSurface[]; sheets: BoardSheet[]; pieces: BoardPiece[]; screws: number; seamLength: number; /** Area covered (mm²). */ area: number };

/** mm: narrower pieces are avoided where there is another way, and marked where there is none. Our starting value. */
const THIN = inches(3);
/** An offcut is worth keeping, and drawing, from this size (mm). */
const KEEP = inches(6);
const EPS = 0.6;

/** Seams from `lo` to `hi`, so that no board is longer than `max`: the first one as far as `first` allows, the others as far as they can. With `at` only there. */
function seamsFrom(lo: number, hi: number, max: number, gap: number, at: number[] | null, first: number): { seams: number[]; loose: number[] } {
  const seams: number[] = [], loose: number[] = [];
  for (let from = lo, limit = Math.min(first, max); hi - from > max + EPS || !seams.length && hi - from > limit + EPS; limit = max) {
    const reach = from + limit + gap / 2, on = at?.filter(x => x > from + inches(4) && x <= reach + EPS && x < hi - 1).at(-1);
    const seam = on ?? reach;
    if (at && on === undefined) loose.push(seam);
    seams.push(seam); from = seam + gap / 2;
  }
  return { seams, loose };
}
type Run = ReturnType<typeof seamsFrom>;
/** Ways to divide a length, each different from the others. */
function runs(lo: number, hi: number, max: number, gap: number, at: number[] | null): Run[] {
  const span = hi - lo, firsts = at ? at.filter(x => x > lo + inches(4) && x - gap / 2 - lo <= max + EPS).map(x => x - gap / 2 - lo + 0.1) : [max, max * 2 / 3, max / 2 - gap / 2, max / 3, ((span + gap) % (max + gap)) - gap].filter(x => x > THIN);
  const flip = ({ seams, loose }: Run): Run => ({ seams: seams.map(x => lo + hi - x).reverse(), loose: loose.map(x => lo + hi - x).reverse() });
  const back = at?.map(x => lo + hi - x).sort((a, b) => a - b) ?? null, all = [seamsFrom(lo, hi, max, gap, at, max), ...firsts.map(f => seamsFrom(lo, hi, max, gap, at, f)), flip(seamsFrom(lo, hi, max, gap, back, max))];
  const seen = new Set<string>();
  return all.filter(r => { const key = r.seams.map(x => x.toFixed(0)).join(); return !seen.has(key) && seen.add(key); }).slice(0, 8);
}
const apart = (a: number[], b: number[], least: number) => a.every(x => b.every(y => Math.abs(x - y) >= least - 1));

/** Where the studs of a surface are: the first one as it was entered, or one spacing from the left, which is how a wall is usually framed. */
function studsOf(b: Box, spacing: number, first: number | undefined): number[] {
  const out: number[] = [], start = (((first ?? spacing) % spacing) + spacing) % spacing || spacing;
  for (let x = b.x0 + start; x < b.x1 - inches(1); x += spacing) out.push(+x.toFixed(4));
  return out;
}

type Raw = { shape: Poly; box: Box };
/** The boards of one layout: every cell of the grid, as far as there is surface behind it. */
function cells(open: Poly[], work: Box, way: Way, stack: number[], per: number[][], gap: number): Raw[] {
  const [u0, u1, v0, v1] = way === 'across' ? [work.x0, work.x1, work.y0, work.y1] : [work.y0, work.y1, work.x0, work.x1], rows = [v0 - gap / 2, ...stack, v1 + gap / 2], out: Raw[] = [];
  for (let r = 0; r + 1 < rows.length; r++) {
    const cuts = [u0 - gap / 2, ...per[r % per.length], u1 + gap / 2], [a, b] = [rows[r] + gap / 2, rows[r + 1] - gap / 2];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const [p, q] = [cuts[k] + gap / 2, cuts[k + 1] - gap / 2], cell = way === 'across' ? rect(p, a, q - p, b - a) : rect(a, p, b - a, q - p);
      for (const shape of intersect(open, [poly(cell)])) { const box = bounds([shape.outer]); if (box.x1 - box.x0 > 3 && box.y1 - box.y0 > 3) out.push({ shape, box }); }
    }
  }
  return out;
}

const cache = new Map<string, unknown>();
function kept<T>(key: string, make: () => T): T {
  if (!cache.has(key)) { cache.set(key, make()); if (cache.size > 400) cache.delete(cache.keys().next().value!); }
  return cache.get(key) as T;
}

/** A drawing turned over its diagonal: what is across in it is up in the other. A ceiling whose joists run across is laid out this way, as if they ran up. */
const swap = ([x, y]: Point): Point => [y, x], swapRing = (r: Ring): Ring => r.map(swap).reverse(), swapBox = (b: Box): Box => ({ x0: b.y0, x1: b.y1, y0: b.x0, y1: b.x1 });
const swapRaw = ({ shape, box }: Raw): Raw => ({ shape: { outer: swapRing(shape.outer), holes: shape.holes.map(swapRing) }, box: swapBox(box) }), swapSeam = (s: Seam): Seam => ({ a: swap(s.a), b: swap(s.b) });
/** Joists run the short way over a room, until someone says otherwise. */
const joistsOf = (s: Surface, way: Way | undefined): Joists | null => { if (!isCeiling(s)) return null; const b = bounds([s.outline]); return way ? way === 'across' ? 'up' : 'across' : w(b) >= h(b) - 1 ? 'up' : 'across'; };

type Asked = { way?: Way; first?: number; /** Where the boards end on a wall that is built before the base. */ reach?: Reach };
type Laid = { way: Way; raw: Raw[]; studs: number[]; seams: Seam[]; loose: Seam[]; seamLength: number };
/** What one more piece, with its cut, seam, tape and screws, may save: this part of a sheet. Our own choice, so that a wall that one board covers gets no seam for the sake of an offcut. */
const PIECE = 0.35;
/** mm: how far a seam stays from the hole of a pipe where it can, so that a pipe seal lies on one board. Our own choice, 1 in. */
const CLEAR = inches(1);
/** Good ways to cover one surface, the best by itself first: few sheets and pieces, no seam without a stud and no narrow pieces. Which one saves most is settled over all surfaces together. `cost` is what speaks against it besides sheets. */
function layOut(s: Surface, floor: boolean, [wide, long]: Point, rule: BoardRule, spacing: number, asked: Asked): (Laid & { cost: number })[] {
  const b = bounds([s.outline]), wall = s.type === 'wall' && !floor, framed = wall || !floor && isCeiling(s), gap = inches(rule.gap), edge = floor ? inches(rule.edge) : 0;
  const work: Box = { x0: b.x0 + edge, x1: b.x1 - edge, y0: b.y0 + (wall ? inches(rule.low) : edge), y1: b.y1 - edge }, room = tileable(s);
  // The gap below follows a sloped pan and the top of a bench, and that round a floor every wall it meets.
  const open = floor && edge ? intersect(room, offset([poly(s.outline)], -edge)) : wall && rule.low ? intersect(room, [poly(s.outline.map(([x, y]): Point => [x, y + inches(rule.low)]))]) : room;
  const studs = !framed ? [] : studsOf(asked.reach?.frame ?? b, spacing, asked.first), least = floor ? inches(rule.stagger) : spacing;
  // Seams right at the corner of a window or niche crack first, so they are a last choice.
  const jambs = s.openings.filter(o => o.type === 'window' || o.type === 'door' || o.type === 'niche').map(o => bounds([o.outline]));
  // A seam through the hole of a valve or an outlet leaves neither board whole round it, and the seal of the pipe has nothing even to sit on.
  const pipes = s.openings.filter(o => o.type === 'pipe' || o.type === 'outlet').map(o => bounds([o.outline])), through = (flat: boolean, stack: Run, per: Run[]): number => pipes.filter(p => {
    const [u0, u1, v0, v1] = flat ? [p.x0, p.x1, p.y0, p.y1] : [p.y0, p.y1, p.x0, p.x1], near = (x: number, a: number, b: number) => x > a - CLEAR && x < b + CLEAR, ends = [-Infinity, ...stack.seams, Infinity];
    return stack.seams.some(v => near(v, v0, v1)) || ends.slice(1).some((top, r) => ends[r] < v1 && top > v0 && per[r % per.length].seams.some(u => near(u, u0, u1)));
  }).length;
  type Try = { cost: number; total: number; raw: Raw[]; way: Way; stack: Run; /** The seams of the rows, over and over. */ per: Run[] };
  const judged = (way: Way, stack: Run, per: Run[]): Try => {
    const flat = way === 'across', rows = stack.seams.length + 1, used = per.slice(0, rows), raw = cells(open, work, way, stack.seams, per.map(x => x.seams), gap), sizes = raw.map(sizeOf);
    const uprights = flat ? used.flatMap(x => x.seams) : stack.seams, loose = flat ? used.reduce((n, x) => n + x.loose.length, 0) : stack.loose.length, thin = sizes.filter(x => Math.min(...x) < THIN).length, bad = jambs.filter(j => uprights.some(x => Math.abs(x - j.x0) < 25 || Math.abs(x - j.x1) < 25)).length;
    const cost = 1.5 * loose + 0.6 * thin + 0.3 * bad + 0.5 * through(flat, stack, per) + PIECE * raw.length;
    return { cost, total: cost + cut(sizes, [wide, long], true).length, raw, way, stack, per };
  };
  const tries = new Map<string, Try>();
  for (const way of asked.way ? [asked.way] : ['across', 'up'] as const) {
    const flat = way === 'across', [u0, u1, v0, v1] = flat ? [work.x0, work.x1, work.y0, work.y1] : [work.y0, work.y1, work.x0, work.x1];
    const along = runs(u0, u1, long, gap, framed && flat ? studs : null), stacks = runs(v0, v1, wide, gap, framed && !flat ? studs : null).filter((r, _, all) => !(floor || flat) || r.seams.length <= Math.min(...all.map(x => x.seams.length)));
    for (const stack of stacks) for (const a of along) for (const c of stack.seams.length ? along : [a]) {
      if (stack.seams.length && (a.seams.length || c.seams.length) && !apart(a.seams, c.seams, least)) continue;
      const now = judged(way, stack, [a, c]), key = `${way} ${now.raw.length}`, had = tries.get(key);
      if (!had || now.total < had.total - 1e-6) tries.set(key, now);
    }
  }
  // Rows that cannot be staggered on these studs are laid all the same: whoever reads the sheet sees where the seams are.
  if (!tries.size) { const way = asked.way ?? 'across', flat = way === 'across', [u0, u1, v0, v1] = flat ? [work.x0, work.x1, work.y0, work.y1] : [work.y0, work.y1, work.x0, work.x1], a = runs(u0, u1, long, gap, framed && flat ? studs : null)[0], stack = runs(v0, v1, wide, gap, framed && !flat ? studs : null)[0]; tries.set('', { cost: 0, total: 0, raw: cells(open, work, way, stack.seams, [a.seams], gap), way, stack, per: [a] }); }
  const found = [...tries.values()].sort((p, q) => p.total - q.total).slice(0, 5);
  // The first or last row may have other seams than the rest: a ripped row in two pieces can often come out of the offcuts of another wall.
  const parted = found.flatMap(t => {
    const flat = t.way === 'across', rows = t.stack.seams.length + 1; if (rows < 2 || t.raw.length > 12) return [];
    const all = Array.from({ length: rows }, (_, r) => t.per[r % t.per.length]), along = flat ? runs(work.x0, work.x1, long, gap, framed ? studs : null) : runs(work.y0, work.y1, long, gap, null);
    return [0, rows - 1].flatMap(r => along.filter(x => x !== all[r] && x.seams.length > all[r].seams.length && apart(x.seams, all[r ? r - 1 : 1].seams, least)).map(x => judged(t.way, t.stack, all.map((old, i) => i === r ? x : old))));
  }).sort((p, q) => p.total - q.total).slice(0, 8);
  return [...found, ...parted].map(best => {
  const flat = best.way === 'across', [u0, u1, v0, v1] = flat ? [work.x0, work.x1, work.y0, work.y1] : [work.y0, work.y1, work.x0, work.x1], at = (u: number, v: number): Point => flat ? [u, v] : [v, u], rows = [v0, ...best.stack.seams, v1];
  const lines = (seams: number[], pick: (r: number) => number[]): Seam[] => [...seams.map(v => ({ a: at(u0, v), b: at(u1, v) })), ...rows.slice(1).flatMap((top, r) => pick(r).map(u => ({ a: at(u, rows[r]), b: at(u, top) })))];
  const inRoom = (x: Seam): Seam[] => { const level = Math.abs(x.a[1] - x.b[1]) < 0.01, strip = level ? rect(Math.min(x.a[0], x.b[0]), x.a[1] - 0.5, Math.abs(x.a[0] - x.b[0]), 1) : rect(x.a[0] - 0.5, Math.min(x.a[1], x.b[1]), 1, Math.abs(x.a[1] - x.b[1])); return intersect(room, [poly(strip)]).map(p => { const q = bounds([p.outer]); return level ? { a: [q.x0, x.a[1]], b: [q.x1, x.a[1]] } : { a: [x.a[0], q.y0], b: [x.a[0], q.y1] }; }); };
  const seams = lines(best.stack.seams, r => best.per[r % best.per.length].seams).flatMap(inRoom), loose = (flat ? lines([], r => best.per[r % best.per.length].loose) : lines(best.stack.loose, () => [])).flatMap(inRoom);
  return { cost: best.cost, way: best.way, raw: best.raw, studs, seams, loose, seamLength: seams.reduce((n, x) => n + Math.hypot(x.a[0] - x.b[0], x.a[1] - x.b[1]), 0) };
  });
}
/** One way for each surface, so that all together take the least: every surface in turn changes to another way as long as that saves something. */
function together(ways: (Laid & { cost: number })[][], sheet: Point): Laid[] {
  const sizes = ways.map(x => x.map(l => l.raw.map(sizeOf))), costOf = (now: number[]) => cut(now.flatMap((k, i) => sizes[i][k]), sheet, true).length + now.reduce((t, k, i) => t + ways[i][k].cost, 0);
  // From two ends, because walls that are alike often only save something when both change: the best for each by itself, and the fewest pieces.
  const ends = [ways.map(() => 0), ways.map(all => all.reduce((least, x, k) => x.cost < all[least].cost - 1e-6 ? k : least, 0))].map(now => {
    let best = costOf(now);
    for (let round = 0, better = true; better && round < 3; round++) {
      better = false;
      ways.forEach((all, i) => { for (let k = 0; k < all.length; k++) { const was = now[i]; if (k === was) continue; now[i] = k; const c = costOf(now); if (c < best - 1e-6) { best = c; better = true; } else now[i] = was; } });
    }
    return { now, best };
  });
  const { now } = ends[1].best < ends[0].best - 1e-6 ? ends[1] : ends[0];
  return ways.map((x, i) => x[now[i]]);
}
const sizeOf = ({ box }: Raw): Point => [box.x1 - box.x0, box.y1 - box.y0];

type Spot = { at: Box; turned: boolean; /** Which piece. */ n: number };
type Bin = { spots: Spot[]; free: Box[] };
const w = (b: Box) => b.x1 - b.x0, h = (b: Box) => b.y1 - b.y0;
/** Fits rectangles on sheets with cuts that run from edge to edge of what is left, the way board is scored and snapped. A few orders are tried, and the one with the fewest sheets wins; then the one that leaves the largest offcut. */
function cut(sizes: Point[], [wide, long]: Point, quick = false): Bin[] {
  const orders = quick ? [(p: Point) => p[0] * p[1]] : [(p: Point) => p[0] * p[1], (p: Point) => Math.max(...p) * 1e4 + Math.min(...p), (p: Point) => Math.min(...p) * 1e4 + Math.max(...p)];
  let best: Bin[] | null = null, spare = -1;
  for (const by of orders) for (const lengthwise of quick ? [true] : [true, false]) {
    const bins: Bin[] = [];
    for (const n of sizes.map((_, i) => i).sort((a, b) => by(sizes[b]) - by(sizes[a]) || a - b)) {
      let spot: { bin: Bin; f: Box; turned: boolean; waste: number } | null = null;
      for (const bin of bins) for (const f of bin.free) for (const turned of [false, true]) {
        const [a, b] = turned ? [sizes[n][1], sizes[n][0]] : sizes[n], [p, q] = [w(f) - a, h(f) - b];
        if (p > -EPS && q > -EPS && (!spot || Math.min(p, q) < spot.waste)) spot = { bin, f, turned, waste: Math.min(p, q) };
      }
      if (!spot) { const bin: Bin = { spots: [], free: [{ x0: 0, y0: 0, x1: long, y1: wide }] }; bins.push(bin); spot = { bin, f: bin.free[0], turned: sizes[n][0] > long + EPS || sizes[n][1] > wide + EPS, waste: 0 }; }
      const { bin, f, turned } = spot, [a, b] = turned ? [sizes[n][1], sizes[n][0]] : sizes[n], [x, y] = [Math.min(f.x1, f.x0 + a), Math.min(f.y1, f.y0 + b)];
      bin.spots.push({ at: { x0: f.x0, y0: f.y0, x1: x, y1: y }, turned, n });
      // What is left is parted by one cut: beside the piece, or above it.
      const beside = lengthwise ? w(f) - a < h(f) - b : w(f) - a >= h(f) - b;
      bin.free.splice(bin.free.indexOf(f), 1, ...[beside ? { x0: x, y0: f.y0, x1: f.x1, y1: y } : { x0: x, y0: f.y0, x1: f.x1, y1: f.y1 }, beside ? { x0: f.x0, y0: y, x1: f.x1, y1: f.y1 } : { x0: f.x0, y0: y, x1: x, y1: f.y1 }].filter(r => w(r) > 1 && h(r) > 1));
    }
    const most = Math.max(0, ...bins.flatMap(x => x.free).map(r => w(r) * h(r)));
    if (!best || bins.length < best.length || bins.length === best.length && most > spare) { best = bins; spare = most; }
  }
  return best ?? [];
}

/** The surface as the board has it: round a ready-made niche the hole is as large as its flange. */
function forBoard(s: Surface): Surface {
  return !s.openings.some(o => o.ready) ? s : { ...s, openings: s.openings.map(o => { if (!o.ready) return o; const b = bounds([o.outline]), [x, y] = o.ready.flange; return { ...o, outline: rect(b.x0 - x, b.y0 - y, b.x1 - b.x0 + 2 * x, b.y1 - b.y0 + 2 * y) }; }) };
}
/** The sill and the top of a niche of board run on over the ends of its two sides, so that the four boards close at the corners. The sides are those that open to the wall and stand upright; the back does not open. */
function overSides(work: Work, thick: number): Map<string, Ring> {
  const inner = new Set(work.groups.get('niches') ?? []), out = new Map<string, Ring>(), upright = (s: Surface) => Math.abs(s.place.tiltDeg - 90) < 45;
  const sides = new Set(work.all.flatMap(m => m.corner !== 'outside' ? [] : [m.one.surface, m.other.surface]).filter(s => inner.has(s) && upright(s)));
  for (const m of work.all) if (m.corner === 'inside') for (const [x, y] of [[m.one, m.other], [m.other, m.one]]) {
    if (x.opening || y.opening || !inner.has(x.surface) || upright(x.surface) || !sides.has(y.surface)) continue;
    const off = (p: Point) => (p[0] - x.a[0]) * x.inward[0] + (p[1] - x.a[1]) * x.inward[1];
    out.set(x.surface.id, (out.get(x.surface.id) ?? x.surface.outline).map((p): Point => Math.abs(off(p)) < 1 ? [p[0] - x.inward[0] * thick, p[1] - x.inward[1] * thick] : p));
  }
  return out;
}
const inRing = (r: Ring, [x, y]: Point) => { let odd = false; r.forEach(([x1, y1], i) => { const [x2, y2] = r[(i + 1) % r.length]; if (y1 > y !== y2 > y && x < x1 + (y - y1) / (y2 - y1) * (x2 - x1)) odd = !odd; }); return odd; };
const inside = (s: Poly, p: Point) => inRing(s.outer, p) && !s.holes.some(r => inRing(r, p));
/** Rows from one end to the other, no farther apart than `every`. */
const rowsIn = (from: number, to: number, every: number): number[] => { const n = Math.max(1, Math.ceil((to - from) / every - 0.01)); return to - from < 5 ? [(from + to) / 2] : Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n); };
/** Screws of one piece: on walls down every stud behind it and along its upright edges, on floors in rows both ways. Where something is cut out there is none. */
function screwsOf({ shape, box }: Raw, laid: Pick<Laid, 'studs'>, wall: boolean, floor: boolean, rule: BoardRule, reach?: Reach): Point[] {
  const e = inches(rule.fromEdge), every = inches(floor ? rule.floor : rule.wall), near = (lo: number, hi: number) => hi - lo > 2.5 * e ? [lo + e, hi - e] : [(lo + hi) / 2, (lo + hi) / 2];
  // Where the board runs on behind its neighbor, the screws stay clear of that neighbor's edge.
  const own = { x0: box.x0 + (reach?.behind[0] && box.x0 < reach.frame.x0 + 1 ? 2 * e : 0), x1: box.x1 - (reach?.behind[1] && box.x1 > reach.frame.x1 - 1 ? 2 * e : 0) };
  const [x0, x1] = near(own.x0, own.x1), [y0, y1] = near(box.y0, box.y1), xs = wall ? [...new Set([x0, ...laid.studs.filter(x => x > box.x0 + inches(1.5) && x < box.x1 - inches(1.5)), x1])] : rowsIn(x0, x1, every), ys = rowsIn(y0, y1, every), c = Math.max(0, inches(rule.fromCorner));
  // The outermost ones move along the edge until they are far enough from the corners.
  const moved = (y: number) => h(box) > 4 * c ? Math.min(box.y1 - c, Math.max(box.y0 + c, y)) : y;
  return xs.flatMap((x, i) => ys.map((y): Point => [x, i === 0 || i === xs.length - 1 ? moved(y) : y])).filter(p => inside(shape, p));
}

function cutOutsOf(s: Surface, { shape, box }: Raw): CutOut[] {
  return s.openings.flatMap((o: Opening): CutOut[] => {
    const hit = intersect([poly(o.outline)], [poly(rect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0))]);
    if (area(hit) < 4 || area([shape]) > (box.x1 - box.x0) * (box.y1 - box.y0) - 4) return [];
    const b = bounds(hit.map(p => p.outer)), r = roundOf(o), notch = b.x0 < box.x0 + 1 || b.y0 < box.y0 + 1 || b.x1 > box.x1 - 1 || b.y1 > box.y1 - 1;
    return [r && !r.square && !notch ? { name: o.name, left: r.at[0] - box.x0, bottom: r.at[1] - box.y0, width: r.d, height: r.d, round: true, notch } : { name: o.name, left: b.x0 - box.x0, bottom: b.y0 - box.y0, width: b.x1 - b.x0, height: b.y1 - b.y0, round: false, notch }];
  });
}

export type BoardOf = Pick<Counts, 'on'> & { product: string; sheet: Point };
/** Steps in the outline of the surface itself, such as over a bench: what they take from the piece, like an opening. */
function stepsOf(s: Surface, { shape, box }: Raw): CutOut[] {
  const gone = subtract(subtract([poly(rect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0))], [shape]), s.openings.map(o => poly(o.outline)));
  return gone.flatMap((g): CutOut[] => { const b = bounds([g.outer]), [a, c] = [b.x1 - b.x0, b.y1 - b.y0]; return Math.min(a, c) < 10 || area([g]) < 0.7 * a * c ? [] : [{ name: 'Step in the edge', left: b.x0 - box.x0, bottom: b.y0 - box.y0, width: a, height: c, round: false, notch: true }]; });
}

/** Kinds of surface that a board lies flat on in mortar, over a wood floor. */
const FLAT: Group[] = ['floors', 'pan'];

/** One kind of board on the surfaces it is for. */
export function layBoards(job: Job, work: Work, { on, product, sheet }: BoardOf): Omit<BoardPlan, 'part'> {
  const here = inGroups(work, on), reaches = boardsFirst(work), lining = overSides(work, boardThick(job)), over = (s: Surface): Surface => { const outline = reaches.get(s.id)?.outline ?? lining.get(s.id); return forBoard(outline ? { ...s, outline } : s); }, rule = ruleOf(product), spacing = job.build?.studs ?? inches(16), asked = job.build?.boards ?? [], floors = new Set(on.filter(g => FLAT.includes(g)).flatMap(g => work.groups.get(g) ?? []));
  const short: Point = [Math.min(...sheet), Math.max(...sheet)], key = JSON.stringify([product, short, spacing, here.map(s => [s.id, s.name, s.type, s.outline, s.openings, floors.has(s), asked.find(a => a.surface === s.id), reaches.get(s.id), lining.get(s.id), isCeiling(s)])]);
  const plan = kept(key, () => {
    let n = 0;
    const chosen = together(here.map(s => { const floor = floors.has(s), wish = asked.find(a => a.surface === s.id), reach = reaches.get(s.id); const joists = floor ? null : joistsOf(s, wish?.way);
      return kept(JSON.stringify([product, short, spacing, s.type, s.outline, s.openings, floor, wish, reach, lining.get(s.id), joists]), () => {
        if (!joists) return layOut(over(s), floor, short, rule, spacing, { way: wish?.way, first: wish?.first, reach });
        const all = over(s), turned = joists === 'up' ? all : { ...all, outline: swapRing(all.outline), openings: all.openings.map(o => ({ ...o, outline: swapRing(o.outline) })) }, laid = layOut(turned, false, short, rule, spacing, { way: 'across', first: wish?.first });
        return joists === 'up' ? laid : laid.map(x => ({ ...x, way: 'up' as const, raw: x.raw.map(swapRaw), seams: x.seams.map(swapSeam), loose: x.loose.map(swapSeam) }));
      }); }), short);
    const surfaces = here.map((s, i): BoardSurface => {
      const floor = floors.has(s), laid = chosen[i], reach = reaches.get(s.id), all = over(s), joists = floor ? null : laid.way === 'across' ? joistsOf(s, 'across') : joistsOf(s, 'up');
      const screwed = (r: Raw): Point[] => !joists ? screwsOf(r, laid, s.type === 'wall' && !floor, floor, rule, reach) : joists === 'up' ? screwsOf(r, laid, true, false, { ...rule, wall: overheadOf(rule).every }) : screwsOf(swapRaw(r), laid, true, false, { ...rule, wall: overheadOf(rule).every }).map(swap);
      const pieces = laid.raw.map((r): BoardPiece => {
        const size = sizeOf(r), cutOuts = [...cutOutsOf(all, r), ...stepsOf(all, r)], full = Math.abs(Math.min(...size) - short[0]) < EPS && Math.abs(Math.max(...size) - short[1]) < EPS && !cutOuts.length;
        const skew = r.shape.outer.some((p, i) => { const q = r.shape.outer[(i + 1) % r.shape.outer.length]; return Math.min(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) > 1.5 && Math.hypot(p[0] - q[0], p[1] - q[1]) > 25; }); // not the short sides of a round notch
        return { label: `B${++n}`, surface: s, shape: r.shape, box: r.box, size, cutOuts, screws: screwed(r), whole: full && !skew, skew, thin: Math.min(...size) < THIN && Math.min(w(bounds([s.outline])), h(bounds([s.outline]))) > THIN };
      });
      return { surface: s, outline: all.outline, frame: reach?.frame ?? bounds([s.outline]), first: reach ? reach.behind.some(Boolean) : null, floor, way: laid.way, pieces, studs: laid.studs, joists, seams: laid.seams, loose: laid.loose, seamLength: laid.seamLength };
    });
    const pieces = surfaces.flatMap(x => x.pieces), bins = cut(pieces.map(p => p.size), short);
    const sheets = bins.map((b): BoardSheet => ({ pieces: b.spots.map(x => ({ piece: pieces[x.n], at: x.at, turned: x.turned })), left: b.free.filter(r => Math.min(w(r), h(r)) >= KEEP) }));
    // Whole sheets first, then those that are cut, in the order in which their first piece goes up.
    const first = (x: BoardSheet) => Math.min(...x.pieces.map(p => pieces.indexOf(p.piece)));
    sheets.sort((a, b) => Number(b.pieces.every(p => p.piece.whole)) - Number(a.pieces.every(p => p.piece.whole)) || first(a) - first(b));
    return { product, rule, sheet: short, surfaces, sheets, pieces, screws: pieces.reduce((t, p) => t + p.screws.length, 0), seamLength: surfaces.reduce((t, x) => t + x.seamLength, 0), area: here.reduce((t, s) => t + area(tileable(over(s))), 0) };
  });
  // The same outlines can belong to a job that was read again: hand out its own surfaces.
  return plan.surfaces.every((x, i) => x.surface === here[i]) ? plan : relinked(plan, here);
}
function relinked(plan: Omit<BoardPlan, 'part'>, here: Surface[]): Omit<BoardPlan, 'part'> {
  const now = new Map(plan.surfaces.flatMap((x, i) => x.pieces.map(p => [p, { ...p, surface: here[i] }] as const)));
  return { ...plan, surfaces: plan.surfaces.map((x, i) => ({ ...x, surface: here[i], pieces: x.pieces.map(p => now.get(p)!) })), pieces: plan.pieces.map(p => now.get(p)!), sheets: plan.sheets.map(s => ({ ...s, pieces: s.pieces.map(p => ({ ...p, piece: now.get(p.piece)! })) })) };
}

/** Upright rows of screws that no seam and no inside corner covers: where screws have to be sealed too, a band goes over each. Rows of boards above each other are one. On a ceiling they run along the joists. */
export function screwRows(work: Work, x: Pick<BoardSurface, 'surface' | 'pieces' | 'seams' | 'joists'>): Seam[] {
  if (x.joists === 'across') {
    const turn = new Map(work.all.flatMap(m => [m.one, m.other]).filter(q => q.surface === x.surface).map(q => [q, { ...q, a: swap(q.a), b: swap(q.b) }])), s = { ...x.surface, outline: swapRing(x.surface.outline) };
    return screwRows({ ...work, all: work.all.map(m => ({ ...m, one: turn.has(m.one) ? { ...turn.get(m.one)!, surface: s } : m.one, other: turn.has(m.other) ? { ...turn.get(m.other)!, surface: s } : m.other })) }, { surface: s, joists: 'up', seams: x.seams.map(swapSeam), pieces: x.pieces.map(p => ({ ...p, box: swapBox(p.box), screws: p.screws.map(swap) })) }).map(swapSeam);
  }
  const b = bounds([x.surface.outline]), met = (at: number) => work.all.some(m => m.corner === 'inside' && [m.one, m.other].some(q => q.surface === x.surface && !q.opening && Math.abs(q.a[0] - q.b[0]) < 50 && Math.abs((q.a[0] + q.b[0]) / 2 - at) < 30)), rows: Seam[] = [];
  const seamAt = (u: number, y0: number, y1: number) => x.seams.some(s => Math.abs(s.a[0] - s.b[0]) < 1 && Math.abs(s.a[0] - u) < 30 && Math.min(s.a[1], s.b[1]) < y1 - 1 && Math.max(s.a[1], s.b[1]) > y0 + 1);
  for (const p of x.pieces) for (const [u, on] of Map.groupBy(p.screws, q => +q[0].toFixed(1))) {
    const ys = on.map(q => q[1]), [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    if (seamAt(u, y0, y1) || (u < b.x0 + 30 || u > b.x1 - 30) && met(u < b.x0 + 30 ? b.x0 : b.x1)) continue;
    rows.push({ a: [u, Math.max(p.box.y0, b.y0, y0 - inches(2.5))], b: [u, Math.min(p.box.y1, y1 + inches(2.5))] });
  }
  rows.sort((p, q) => p.a[0] - q.a[0] || p.a[1] - q.a[1]);
  return rows.reduce<Seam[]>((out, r) => { const last = out.at(-1); if (last && Math.abs(last.a[0] - r.a[0]) < 1 && r.a[1] - last.b[1] < inches(3)) out[out.length - 1] = { a: last.a, b: r.b }; else out.push(r); return out; }, []);
}
export const lengthOf = (all: Seam[]): number => all.reduce((n, x) => n + Math.hypot(x.a[0] - x.b[0], x.a[1] - x.b[1]), 0);

/** Every kind of board in the job, laid out. A second kind goes on counting where the first one stopped, so that no number is there twice. */
export function boardPlans(job: Job, work: Work): BoardPlan[] {
  let before = 0;
  return job.parts.flatMap((part): BoardPlan[] => {
    if (part.counts?.by !== 'boards' || !part.counts.board) return [];
    const plan = layBoards(job, work, { on: part.counts.on, ...part.counts.board }), from = before;
    if (!plan.pieces.length) return [];
    before += plan.pieces.length;
    if (!from) return [{ ...plan, part }];
    const now = new Map(plan.pieces.map((p, i) => [p, { ...p, label: `B${from + i + 1}` }]));
    return [{ ...plan, part, pieces: plan.pieces.map(p => now.get(p)!), surfaces: plan.surfaces.map(x => ({ ...x, pieces: x.pieces.map(p => now.get(p)!) })), sheets: plan.sheets.map(s => ({ ...s, pieces: s.pieces.map(p => ({ ...p, piece: now.get(p.piece)! })) })) }];
  });
}
/** What a person should look at before cutting. */
export function boardProblems({ surfaces, sheet, rule }: BoardPlan, studs: number): string[] {
  const out: string[] = [], open = surfaces.filter(x => x.loose.length), loose = open.filter(x => !x.joists), above = open.filter(x => x.joists), thin = surfaces.flatMap(x => x.pieces.filter(p => p.thin));
  if (loose.length) out.push(`${loose.map(x => x.surface.name).join(', ')}: a seam has no stud behind it. Put in blocking or a stud there, or change where the first stud is.`);
  if (above.length) out.push(`${above.map(x => x.surface.name).join(', ')}: a seam has no joist above it. Put in blocking there, or change where the first joist is.`);
  const heavy = surfaces.filter(x => x.joists && !rule.overhead); if (heavy.length) out.push(`${heavy.map(x => x.surface.name).join(', ')}: ask the maker how far apart the screws may be on a ceiling, and what weight the board may carry there.`);
  if (thin.length) out.push(`${thin.map(p => p.label).join(', ')}: narrower than 3 in, which is hard to fasten. Shift the first stud or turn the boards.`);
  for (const x of surfaces) for (const p of x.pieces) if (Math.min(...p.size) > sheet[0] + EPS || Math.max(...p.size) > sheet[1] + EPS) out.push(`${p.label} is larger than a sheet.`);
  if (rule.studs && studs > inches(rule.studs) + 1 && surfaces.some(x => x.studs.length)) out.push(`This board is for studs up to ${rule.studs} in apart.`);
  return out;
}

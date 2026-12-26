// Shower floors drawn for the pan they lie in, for a floor that falls one way to a drain along its low side. Made by rule from the size of
// the free floor, so nothing is stretched and no drawing is cut off at a wall. The lines run with the water or across it, and end at the drain on purpose.
// Every piece is a cell between two lines, a few inches long: many joints, for the fall and for grip. All sizes are our own choices.
//
// As in any inlay design: inches, y down, 0, 0 in the middle. The drain is at the bottom.
import type { Job, Surface } from './job.ts';
import { area, bounds, offset, subtract, type Point } from './geometry.ts';
import type { InlayDesign, Part } from './inlayDesign.ts';
import { roundOf } from './round.ts';
import { takenByCorners } from './sides.ts';
import { tileable } from './surface.ts';
import { inches } from './units.ts';

/** A line between two rows of pieces, with how far along each point is. */
export type Line = { at: Point; along: number }[];
/** The same numbers each time for the same seed. */
export const random = (seed: number) => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const round = (n: number) => Math.round(n * 1000) / 1000 + 0; // never -0, which a job file does not keep
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The part of a line from one place along it to another. */
function between(line: Line, from: number, to: number): Point[] {
  const spot = (t: number): Point => { const i = line.findIndex(p => p.along >= t); if (i < 0) return line.at(-1)!.at; if (!i) return line[0].at; const a = line[i - 1], b = line[i], k = (t - a.along) / (b.along - a.along || 1); return [mix(a.at[0], b.at[0], k), mix(a.at[1], b.at[1], k)]; };
  return [spot(from), ...line.filter(p => p.along > from + 0.05 && p.along < to - 0.05).map(p => p.at), spot(to)];
}

/** How many letters a stone has at most. Touching pieces with one letter would become one piece, so pieces of one stone that touch have letters of their own: O1, O2, O3. */
const LETTERS = 4;
/** Pieces between neighboring lines, broken like bricks. `shade` says which stone of the row of stones suits a place: 1.4 is mostly the second and at times the third. */
export function cells(rows: [Line, Line][], length: number, stones: string[], shade: (p: Point, row: number) => number, chance: () => number, /** Where along a row no joint may stand: it goes to the nearer end. */ keepOff: (row: number) => [number, number][] = () => [], /** The fewest pieces in a row. */ fewest = 2): Part[] {
  const out: Part[] = [];
  let before: { from: number; to: number; code: string }[] = [];
  rows.forEach(([a, b], row) => {
    const start = Math.min(a[0].along, b[0].along), end = Math.max(a.at(-1)!.along, b.at(-1)!.along), n = Math.max(fewest, Math.round((end - start) / length)), step = (end - start) / n;
    // Every other row begins with a half piece, and no joint stands exactly where the rule puts it.
    const breaks = [start, ...Array.from({ length: row % 2 ? n : n - 1 }, (_, i) => start + (i + (row % 2 ? 0.5 : 1)) * step + (chance() - 0.5) * step * 0.24)
      // Never close to a joint of the row before: four corners in one spot look like a mistake, and leave the engine a crumb to divide.
      .map(t => { const near = before.map(x => x.from).find(x => Math.abs(x - t) < APART); return near === undefined ? t : near + (t < near ? -APART : APART); })
      .map(t => { const near = keepOff(row).find(([lo, hi]) => t > lo && t < hi); return near ? near[t - near[0] < near[1] - t ? 0 : 1] : t; }), end], now: typeof before = [];
    for (let i = 0; i + 1 < breaks.length; i++) {
      const from = breaks[i], to = breaks[i + 1], ring = [...between(a, from, to), ...between(b, from, to).reverse()], middle: Point = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
      const taken = new Set([now.at(-1)?.code, ...before.filter(x => x.from < to + 0.3 && x.to > from - 0.3).map(x => x.code)]), want = shade(middle, row) + (chance() - 0.5) * 0.7;
      const near = stones.map((_, k) => k).sort((x, y) => Math.abs(x - want) - Math.abs(y - want)), code = near.flatMap(k => Array.from({ length: LETTERS }, (_, n) => stones[k] + (n + 1))).find(c => !taken.has(c))!;
      now.push({ from, to, code });
      out.push({ t: 'shape', s: code, p: ring.map(([x, y]): Point => [round(x), round(y)]) });
    }
    before = now;
  });
  return out;
}
/** Joints of neighboring rows stay this far from each other, in inches. */
const APART = 0.5;
/** Every letter that is used, with the name of its stone. */
export const lettered = (parts: Part[], stones: Record<string, string>): Record<string, string> => Object.fromEntries([...new Set(parts.flatMap(p => 's' in p ? [p.s] : []))].sort().map(c => [c, stones[c.replace(/\d+$/, '')]]));
const SAMPLE = 0.5; // in, between the points of a line
const steps = (from: number, to: number) => { const n = Math.ceil((to - from) / SAMPLE); return Array.from({ length: n + 1 }, (_, i) => mix(from, to, i / n)); };

/** Water that runs to the drain and parts round a few river stones. The lines are those of an ideal flow past round posts, so they close up beside a stone and open before and behind it. */
function riverStones(w: number, h: number): Omit<InlayDesign, 'id'> {
  const chance = random(11), small = Math.min(w, h), rows = Math.max(8, Math.round(w / 2.1)), wide = w / rows;
  // Where the stones lie, in parts of the floor, and how big: uneven on purpose, none near an edge.
  const posts = ([[-0.21, -0.2, 0.085], [0.2, 0.06, 0.1], [-0.09, 0.24, 0.06], ...(w > 1.35 * h ? [[0.36, -0.24, 0.06], [-0.37, 0.12, 0.07]] : [])] as const).map(([x, y, r]) => ({ x: x * w, y: y * h, r: r * small }));
  const calm = (x: number) => 1 - (2 * x / w) ** 4, sway = (y: number) => 0.035 * w * Math.sin((y / h + 0.12) * 5.2);
  const push = (x: number, y: number, skip = -1) => posts.reduce((s, p, i) => { if (i === skip) return s; const X = x - p.x, Y = y - p.y, r2 = X * X + Y * Y; return s - (r2 < p.r ** 2 ? X : p.r ** 2 * X / r2); }, 0);
  const flow = (x: number, y: number) => x + calm(x) * (push(x, y) - sway(y));
  // A line of the flow goes to the middle of each stone, so that rows part there and none is split.
  const lineOf = (p: typeof posts[number], i: number) => (p.x + calm(p.x) * (push(p.x, p.y, i) - sway(p.y))) / wide + rows / 2;
  for (let k = 0; k < 6; k++) posts.forEach((p, i) => { const at = lineOf(p, i); p.x += (Math.round(at) - at) * wide; });
  const ys = steps(-h / 2, h / 2);
  /** Where a line of the flow is at a height: the side of a stone it passes on is told by `last`. */
  const line = (k: number, last: boolean): Line => ys.map(y => {
    const want = (k - rows / 2) * wide;
    if (k === 0 || k === rows) return { at: [want, y], along: y };
    let lo = -w / 2, hi = w / 2;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2, v = flow(m, y) - want; if (last ? v <= 1e-6 : v < -1e-6) lo = m; else hi = m; }
    return { at: [lo, y], along: y };
  });
  const stones = ['O', 'M', 'B', 'J', 'C'], lines = Array.from({ length: rows }, (_, k): [Line, Line] => [line(k, true), line(k + 1, false)]);
  // Deep where the current is, pale in the shallows at both sides, and deeper towards the drain.
  const water = cells(lines, 3.4, stones, ([x, y], row) => 7.4 * Math.abs((x - 0.12 * w * Math.sin(y / h * 3 + 0.6)) / w) + 1.3 * (0.5 - y / h) + (row % 2 ? 0.55 : -0.55), chance,
    // A joint where a row meets a stone would leave a splinter: there the row runs on, and it may break beside the stone.
    row => posts.flatMap((p, i): [number, number][] => { const k = Math.round(lineOf(p, i)); return row === k || row === k - 1 ? [[p.y - p.r - 0.7, p.y - 0.45 * p.r], [p.y + 0.45 * p.r, p.y + p.r + 0.7]] : []; }));
  const pebbles = posts.flatMap(({ x, y, r }, i): Part[] => {
    // A dark stone with a pale vein through it, a little off its middle.
    const turn = [0.5, -0.35, 0.9, -0.8, 0.2][i], c = Math.cos(turn), s = Math.sin(turn), up = r * 0.24, vein = Math.max(0.42, r * 0.13);
    const ring = (keep: (v: number) => number): Point[] => Array.from({ length: 40 }, (_, k) => { const a = k / 40 * 2 * Math.PI, u = r * 1.03 * Math.cos(a), v = keep(r * 1.03 * Math.sin(a)); return [round(x + u * c - v * s), round(y + u * s + v * c)]; });
    const band = (lo: number, hi: number): Point[] => { const e = r * 1.03, at = (v: number) => Math.sqrt(e * e - v * v), n = 6, right = Array.from({ length: n + 1 }, (_, k) => mix(lo, hi, k / n)); return [...right.map((v): Point => [at(v), v]), ...right.reverse().map((v): Point => [-at(v), v])].map(([u, v]) => [round(x + u * c - v * s), round(y + u * s + v * c)]); };
    return [{ t: 'shape', s: i % 2 ? 'K' : 'N', p: ring(v => v) }, { t: 'shape', s: 'T', p: band(up, up + vein) }];
  });
  const parts = [...water, ...pebbles];
  return { canvas: { rect: [w, h] }, sure: 1, ground: 'G', stones: { G: 'macaubas', ...lettered(parts, { O: 'ocean', M: 'macaubas', B: 'bardiglio', J: 'jade', C: 'carrara', N: 'nero', K: 'nero', T: 'calacatta' }) }, parts,
    request: 'water running to the drain, parting round a few dark river stones' };
}

/** A beach: dry sand at the entrance, a line of foam, and water that deepens to the drain. The rows lie across the fall, so each joint is an edge underfoot. */
function shoreline(w: number, h: number): Omit<InlayDesign, 'id'> {
  const chance = random(5), rows = Math.max(9, Math.round(h / 1.9)), xs = steps(-w / 2, w / 2);
  // Every row takes its bends from its neighbors, strongest at the foam and none at the walls, so rows never pinch.
  const line = (k: number): Line => xs.map(x => { const t = k / rows, free = Math.sin(Math.PI * t), y = -h / 2 + t * h + free * h * (0.05 * Math.sin(x / w * 7 + 0.9 + t * 1.6) + 0.028 * Math.sin(x / w * 15 + 2.2 - t * 2.4)); return { at: [x, y], along: x }; });
  const lines = Array.from({ length: rows }, (_, k): [Line, Line] => [line(k), line(k + 1)]), foam = Math.round(rows * 0.5);
  const parts = [...cells(lines.slice(0, foam), 3.6, ['V', 'R', 'A'], (_, row) => mix(0.1, 1.9, row / Math.max(1, foam - 1)) + (row % 2 ? 0.45 : -0.35), chance),
    ...cells(lines.slice(foam, foam + 1), 3, ['T'], () => 0, chance),
    ...cells(lines.slice(foam + 1), 3.6, ['J', 'M', 'O', 'D'], (_, row) => mix(0.1, 2.6, row / Math.max(1, rows - foam - 2)) + (row % 2 ? 0.45 : -0.35), chance)];
  return { canvas: { rect: [w, h] }, sure: 1, ground: 'G', stones: { G: 'macaubas', ...lettered(parts, { V: 'travertine', R: 'crema', A: 'calacatta', T: 'thassos', J: 'jade', M: 'macaubas', O: 'ocean', D: 'sodalite' }) }, parts,
    request: 'sand at the entrance, a line of foam, and water that deepens to the drain' };
}

/** Mountains one behind the other under a pale sky. They are drawn upright here and then turned, so they stand upright for someone who looks across the floor to the drain. */
function ridges(w: number, h: number): Omit<InlayDesign, 'id'> {
  const chance = random(23), rows = Math.max(9, Math.round(h / 2)), xs = steps(-w / 2, w / 2);
  const peak = (x: number, at: number, half: number) => Math.max(0, 1 - Math.abs(x / w - at) / half);
  const line = (k: number): Line => xs.map(x => { const t = k / rows, free = Math.sin(Math.PI * t) ** 0.8; return { at: [x, -h / 2 + t * h + free * h * (0.06 - 0.17 * peak(x, -0.3 + 0.26 * t, 0.27) - 0.12 * peak(x, 0.36 - 0.24 * t, 0.2) - 0.05 * peak(x, 0.1 - 0.3 * t, 0.09))], along: x }; });
  const lines = Array.from({ length: rows }, (_, k): [Line, Line] => [line(k), line(k + 1)]);
  const drawn = cells(lines, 3.8, ['C', 'B', 'M', 'S', 'V', 'K'], (_, row) => mix(-0.2, 5.2, row / (rows - 1)) + (row % 2 ? 0.4 : -0.4), chance), parts = drawn.map(p => p.t === 'shape' ? { ...p, p: p.p.map(([x, y]): Point => [-x, -y]) } : p);
  return { canvas: { rect: [w, h] }, sure: 1, ground: 'G', stones: { G: 'bardiglio', ...lettered(parts, { C: 'carrara', B: 'bardiglio', M: 'macaubas', S: 'ocean', V: 'verde', K: 'nero' }) }, parts, request: 'dark ridges at the entrance, one behind the other, and pale sky at the drain' };
}

const MADE = [['river-stones', riverStones], ['shoreline', shoreline], ['ridges', ridges]] as const;
/** Shop limits these floors start with (mm), our own: pieces short enough for the fall and for grip, with joints wide enough to grout. */
export const FLOOR_SHOP = { maxPiece: inches(5), joint: inches(1 / 16) };

/** The free floor above a drain that lies along the whole low side of a wet floor, with the gap at its edges taken off. Null for any other floor. */
export function drainFloor(job: Job, s: Surface, gap = inches(1 / 8)): { center: Point; size: [number, number] } | null {
  if (!s.wet || s.type !== 'floor' || s.openings.length !== 1 || s.openings[0].type !== 'drain' || roundOf(s.openings[0])) return null;
  const room = offset(subtract(tileable(s), takenByCorners(job, s)), -gap);
  if (room.length !== 1 || room[0].holes.length) return null;
  const b = bounds([room[0].outer]), w = b.x1 - b.x0, h = b.y1 - b.y0;
  // A true rectangle, with the drain below it: not a floor the drain only reaches into.
  if (area(room) < w * h * 0.998 || bounds([s.openings[0].outline]).y1 > b.y0 + 1 || w < inches(20) || h < inches(20)) return null;
  return { center: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], size: [w, h] };
}
/** The floors made for a size (mm). */
export const floorArt = ([w, h]: [number, number]): InlayDesign[] => MADE.map(([id, make]) => ({ id, ...make(Math.floor(w / inches(1) * 1000) / 1000, Math.floor(h / inches(1) * 1000) / 1000) }));

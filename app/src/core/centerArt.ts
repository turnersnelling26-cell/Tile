// Stone floors for a shower whose drain is in the middle: four slopes that meet in valleys, or five in a neo-angle shower. Each slope is a face of its own, cut and set by itself, so every
// row is drawn to end exactly at a valley, at the same distance from the drain as the row of the slope beside it. The rings then close round the drain, and no
// piece lies across a valley, where it would rock. Made by rule from the pan, as in floorArt.ts; sizes are our own choices.
import { corner, FROND_STONES, type Slope } from './cornerArt.ts';
import { cells, FLOOR_SHOP, lettered, random, type Line } from './floorArt.ts';
import { bounds, offset, subtract, tidy, type Point, type Ring } from './geometry.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { newId, type Job, type Material, type Surface } from './job.ts';
import { newInlay } from './starter.ts';
import { takenByCorners } from './sides.ts';
import { tileable, toRoom, type Vec3 } from './surface.ts';
import { inches, MM_PER_IN } from './units.ts';

/** One slope: its free outline (mm), drain edge first, then the valley, the wall and the other valley. */
export type Face = { surface: Surface; ring: [Point, Point, Point, Point]; /** A wall goes up from its outer side: not glass or an entrance. */ walled: boolean };
/** Left open along a wall and on each side of a valley. */
export const CENTER_GAP = inches(1 / 16);

/** The sides of a slope as four corners, drain edge first. The slope of a slanted entrance is a triangle that starts at one corner of the drain: that corner counts twice. */
const quad = <T,>(ring: T[]): [T, T, T, T] => (ring.length === 3 ? [ring[0], ...ring] : ring) as [T, T, T, T];
/** The slopes round a drain that `s` belongs to, starting with it: four, or five in a neo-angle shower. Null for any other floor. */
export function centerFloor(job: Job, s: Surface): Face[] | null {
  const slope = (x: Surface) => x.type === 'floor' && x.wet && (x.outline.length === 4 || x.outline.length === 3) && !x.openings.length, all = job.surfaces.filter(slope);
  if (!slope(s) || all.length < 4) return null;
  const same = (a: Vec3, b: Vec3) => a.every((n, i) => Math.abs(n - b[i]) < 1);
  const round: Surface[] = [s];
  const follows = (x: Surface, last: Surface) => { const a = quad(x.outline), b = quad(last.outline); return same(toRoom(x, a[0]), toRoom(last, b[1])) && same(toRoom(x, a[3]), toRoom(last, b[2])); };
  while (round.length < 5 && !(round.length === 4 && follows(s, round[3]))) { const next = all.find(x => !round.includes(x) && follows(x, round.at(-1)!)); if (!next) return null; round.push(next); }
  if (!follows(s, round.at(-1)!)) return null;
  const faces: Face[] = [];
  for (const x of round) {
    // Where the tile of a wall or curb stands on it, the floor is that much smaller.
    const inner = tidy(offset(subtract(tileable(x), takenByCorners(job, x)), -CENTER_GAP), 0.2);
    if (inner.length !== 1 || inner[0].holes.length || inner[0].outer.length !== x.outline.length) return null;
    const free = x.outline.map(p => inner[0].outer.reduce((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) < Math.hypot(b[0] - p[0], b[1] - p[1]) ? a : b)), ring = quad(free);
    if (new Set(free).size !== free.length || depthOf(ring) < inches(9)) return null;
    faces.push({ surface: x, ring, walled: standsAt(job, x) });
  }
  return faces;
}
/** Whether a wall stands on the outer side of a slope. A curb is no wall. */
function standsAt(job: Job, slope: Surface): boolean {
  const [a, b] = quad(slope.outline).slice(2).map(p => toRoom(slope, p)), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return job.surfaces.some(w => {
    if (w.type !== 'wall') return false;
    const at = w.outline.map(p => toRoom(w, p)), high = at.map(p => p[2]); if (Math.max(...high) - Math.min(...high) < inches(24)) return false;
    const p = at.reduce((x, y) => y[0] + y[1] * 1e-3 < x[0] + x[1] * 1e-3 ? y : x), q = at.reduce((x, y) => Math.hypot(y[0] - p[0], y[1] - p[1]) > Math.hypot(x[0] - p[0], x[1] - p[1]) ? y : x), l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1) return false;
    const t = ((m[0] - p[0]) * (q[0] - p[0]) + (m[1] - p[1]) * (q[1] - p[1])) / l, off = Math.abs((m[0] - p[0]) * (q[1] - p[1]) - (m[1] - p[1]) * (q[0] - p[0])) / l;
    return t > 0 && t < l && off < inches(1);
  });
}
/** How far it is from the drain edge to the wall, straight up the slope. */
const depthOf = ([a, b, c, d]: Ring): number => { if (a === b) [a, b, c, d] = [d, c, a, b]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (p: Point) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; return (at(c) + at(d)) / 2; };

/** The shortest stone at the end of a row where there are five slopes, in inches. */
const END = 2.2;
/** `lines` says how far out a line lies, 0 at the drain and 1 at the wall, for a place along the slope from valley to valley (0 to 1). At both valleys every slope must say the same. */
type Rule = { /** Grows from the corner where two walls meet, and is not made of rows round the drain. */ corner?: true; id: string; name: string; words: string; stones: Record<string, string>; long: number; ground: string; line: (t: number, u: number, face: number, rows: number) => number; shade: (row: number, rows: number, u: number, face: number) => { stones: string[]; want: number } };
const tri = (x: number) => 4 * Math.abs(x - Math.floor(x + 0.5)) - 1; // 1 at a half, -1 at whole numbers
/** Bends least at the drain and at the wall, so rows never pinch there. */
const free = (t: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
export const CENTER_ART: Rule[] = [
  { id: 'tide-pool', name: 'Tide pool', words: 'Pale sand at the walls, a ring of foam, and water that deepens to the drain, in rows that ripple like a pool.', ground: 'macaubas', long: 3.4,
    stones: { V: 'travertine', R: 'crema', A: 'calacatta', T: 'thassos', J: 'jade', M: 'macaubas', O: 'ocean', D: 'sodalite' },
    line: (t, u, face, rows) => t + free(t) * Math.sin(Math.PI * u) * (0.75 / rows) * Math.sin(u * 9 + face * 2.1 + t * 5),
    shade: (row, rows) => { const foam = Math.round(rows * 0.55), k = 0.1; return row === foam ? { stones: ['T'], want: 0 } : row < foam ? { stones: ['D', 'O', 'M', 'J'], want: row / Math.max(1, foam - 1) * 2.7 + k } : { stones: ['A', 'R', 'V'], want: (row - foam - 1) / Math.max(1, rows - foam - 2) * 1.8 + k }; } },
  { id: 'drain-star', name: 'Drain star', words: 'An eight-point star that opens from the drain in rings of black, white and green, and fades into quiet cream at the walls.', ground: 'crema', long: 3.2,
    stones: { N: 'nero', T: 'calacatta', E: 'verde', J: 'jade', R: 'crema', V: 'travertine' },
    // A point over every valley and one in the middle of every slope.
    line: (t, u, _face, rows) => t + free(t) ** 0.8 * (1.05 / rows) * tri(2 * u + 0.5),
    shade: (row, rows) => { const at = (row + 0.5) / rows, ring = ['N', 'T', 'E', 'T', 'J']; return at < 0.62 ? { stones: [ring[Math.min(ring.length - 1, Math.floor(at / 0.62 * ring.length))]], want: 0 } : { stones: ['R', 'V'], want: row % 2 ? 0.6 : -0.1 }; } },
  { id: 'agate', name: 'Agate', words: 'Bands of warm stone, wide and narrow, that wander round the drain like a slice of agate.', ground: 'nero', long: 3.8,
    stones: { K: 'emperador', C: 'terracotta', S: 'rosa', R: 'crema', T: 'thassos', G: 'onyx', V: 'travertine' },
    line: (t, u, face, rows) => t + free(t) * ((0.22 / rows) * Math.sin(t * 17) + Math.sin(Math.PI * u) * (1 / rows) * (0.8 * Math.sin(u * 5 + face * 1.7 + t * 2) + 0.35 * Math.sin(u * 13 + face * 4.1 - t * 3))),
    shade: (row, rows) => { const bands = ['K', 'C', 'S', 'T', 'G', 'C', 'R', 'S', 'V', 'K', 'R', 'V'], k = Math.floor((row + 0.5) / rows * bands.length); return { stones: [bands[k], bands[Math.min(bands.length - 1, k + 1)]], want: 0.1 }; } },
  { id: 'corner-fronds', name: 'Corner fronds', corner: true, words: 'Long fronds of pale and taupe marble that spring from the corner of the walls, bend round the drain and open toward the glass, over still blue-gray water.', ground: 'bluestone', long: 4, stones: FROND_STONES,
    line: t => t, shade: () => ({ stones: ['B'], want: 0 }) },
];

/** The ones that can be drawn for these slopes, with words that fit them. The fronds are drawn for a corner with four slopes, and the star is lopsided on five. */
export const centerRules = (faces: Face[]): Rule[] => faces.length === 4 ? CENTER_ART : CENTER_ART.filter(r => !r.corner && r.id !== 'drain-star');
/** One of them for the slopes: a drawing for each, with its middle on the surface (mm). */
export function centerArt(rule: Rule, faces: Face[]): { surface: Surface; design: InlayDesign; center: Point }[] {
  if (rule.corner) return fromCorner(rule, faces);
  const depths = faces.map(f => depthOf(f.ring) / MM_PER_IN), few = Math.min(...depths), rows = Math.max(6, Math.min(Math.floor(few / 1.15), Math.round(Math.sqrt(few * Math.max(...depths)) / 1.8)));
  const five = faces.length === 5, wide = faces.map(({ ring: [, , a, b] }) => Math.hypot(a[0] - b[0], a[1] - b[1]));
  return faces.map(({ surface, ring }, face) => {
    // The same waves on a slope half as wide would be twice as steep. At the valleys, where u is 0 or 1, nothing changes: there the slopes must agree.
    const calm = five ? wide[face] / Math.max(...wide) : 1;
    const b = bounds([ring]), center: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], chance = random(31 + face);
    // Inches, y down, 0, 0 in the middle.
    const [d0, d1, w1, w0] = ring.map(([x, y]): Point => [(x - center[0]) / MM_PER_IN, (center[1] - y) / MM_PER_IN]), mix = (p: Point, q: Point, k: number): Point => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    const at = (u: number, t: number) => mix(mix(d0, d1, u), mix(w0, w1, u), t), out = (k: number, u: number) => k <= 0 ? 0 : k >= rows ? 1 : calm === 1 ? rule.line(k / rows, u, face, rows) : rule.line(k / rows, 0, face, rows) * (1 - calm) + rule.line(k / rows, u, face, rows) * calm;
    const turn = Math.sign(d1[0] - d0[0] || w1[0] - w0[0]) || 1, n = Math.max(24, Math.ceil(Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) / 0.5 / 4) * 4);
    const line = (k: number, row: number): Line => Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return { at: at(u, out(k, u)), along: at(u, (row + 0.5) / rows)[0] * turn }; });
    const parts = Array.from({ length: rows }, (_, row) => { const s = rule.shade(row, rows, 0, face); return { row, s }; });
    // Every row has stones of its own, so the rows are made one by one and keep the letters of the row before out of their own.
    const shapes = cells(parts.map(({ row }): [Line, Line] => [line(row, row), line(row + 1, row)]), rule.long, Object.keys(rule.stones), (_, row) => { const { stones, want } = parts[row].s, i = Math.max(0, Math.min(stones.length - 1, Math.round(want + (chance() - 0.5) * 0.5))); return Object.keys(rule.stones).indexOf(stones[i]); }, () => 0.5 + (chance() - 0.5) * 0.9,
      // Five slopes are narrower and more askew: no joint near a valley, where it would leave a sliver, and one stone in the point of the triangle.
      five ? row => { const [a, b] = [0, 1].map(u => at(u, (row + 0.5) / rows)[0] * turn); return [[-Infinity, Math.min(a + END, (a + b) / 2)], [Math.max(b - END, (a + b) / 2), Infinity]]; } : undefined, five ? 1 : 2);
    // Where a slope starts in a point, the first row does too.
    if (ring[0] === ring[1]) for (const c of shapes) if (c.t === 'shape') c.p = c.p.filter((p, i, all) => { const q = all[(i + 1) % all.length]; return p[0] !== q[0] || p[1] !== q[1]; });
    return { surface, center, design: { id: rule.id, canvas: { rect: [Math.round((b.x1 - b.x0) / MM_PER_IN * 1000) / 1000, Math.round((b.y1 - b.y0) / MM_PER_IN * 1000) / 1000] }, sure: 1, ground: 'G', stones: { G: rule.ground, ...lettered(shapes, rule.stones) }, parts: shapes, request: rule.words } };
  });
}

/** The corner a drawing grows from: where two walls meet, best with none across from it; of two alike the one at the back, then the left. Given as the slope before it, whose far valley ends there. */
export function growsFrom(faces: Face[]): number {
  const score = faces.map((f, i) => { const [x, y] = toRoom(f.surface, f.surface.outline[2]), on = (k: number) => Number(faces[(i + k) % 4].walled); return (on(0) + on(1)) * 1e9 - (on(2) + on(3)) * 1e8 + y * 10 - x; });
  return score.indexOf(Math.max(...score));
}
function fromCorner(rule: Rule, faces: Face[]): ReturnType<typeof centerArt> {
  const first = growsFrom(faces), round = [0, 1, 2, 3].map(k => faces[(first + k) % 4]), flat = (f: Face, p: Point): Point => { const [x, y] = toRoom(f.surface, p); return [x / MM_PER_IN, y / MM_PER_IN]; };
  // Seen from above with the corner at 0, 0 and the walls along the axes.
  const o = flat(round[0], round[0].surface.outline[2]), along = (p: Point, l = Math.hypot(p[0] - o[0], p[1] - o[1])): Point => [(p[0] - o[0]) / l, (p[1] - o[1]) / l], ex = flat(round[0], round[0].surface.outline[3]), ey = flat(round[1], round[1].surface.outline[2]), x = along(ex), y = along(ey);
  const plan = (p: Point): Point => [(p[0] - o[0]) * x[0] + (p[1] - o[1]) * x[1], (p[0] - o[0]) * y[0] + (p[1] - o[1]) * y[1]], outer = round.map(f => f.surface.outline.map(p => plan(flat(f, p))) as Slope);
  const drawn = corner({ size: [Math.hypot(ex[0] - o[0], ex[1] - o[1]), Math.hypot(ey[0] - o[0], ey[1] - o[1])], drain: [outer[0][1], outer[2][1]] }, outer);
  return round.map(({ surface, ring }, i) => {
    const b = bounds([ring]), center: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], [d0, d1, w1, w0] = outer[i], l = Math.hypot(d1[0] - d0[0], d1[1] - d0[1]), e = [(d1[0] - d0[0]) / l, (d1[1] - d0[1]) / l], up = ([a, c]: Point): Point => [(a - d0[0]) * e[0] + (c - d0[1]) * e[1], Math.abs((a - d0[0]) * e[1] - (c - d0[1]) * e[0])], [a1, h] = up(w1), [a0] = up(w0);
    // By how far out and how far from valley to valley a point is, so that both sides of a valley keep the same places.
    const lay = (p: Point): Point => { const [s, v] = up(p), t = v / h, lo = a0 * t, hi = l + (a1 - l) * t, u = (s - lo) / (hi - lo), q = [0, 1].map(k => (ring[0][k] + (ring[1][k] - ring[0][k]) * u) * (1 - t) + (ring[3][k] + (ring[2][k] - ring[3][k]) * u) * t); return [Math.round((q[0] - center[0]) / MM_PER_IN * 1e4) / 1e4 + 0, Math.round((center[1] - q[1]) / MM_PER_IN * 1e4) / 1e4 + 0]; };
    const parts = drawn[i].map(c => ({ t: 'shape' as const, s: c.stone, p: c.ring.map(lay) }));
    return { surface, center, design: { id: rule.id, canvas: { rect: [Math.round((b.x1 - b.x0) / MM_PER_IN * 1000) / 1000, Math.round((b.y1 - b.y0) / MM_PER_IN * 1000) / 1000] }, sure: 1, ground: 'W', stones: { W: rule.ground, ...lettered(parts, rule.stones) }, parts, request: rule.words } };
  });
}

/** Lays one on all the slopes, in place of what is on them. */
export function layCenter(job: Job, rule: Rule, faces: Face[], grout: string): { job: Job; layers: string[]; gone: string[] } {
  const on = new Set(faces.map(f => f.surface.id)), old = job.layers.filter(l => on.has(l.surface)), mortar = old[0]?.mortar ?? null, layers = job.layers.filter(l => !on.has(l.surface)), materials: Material[] = [...job.materials], ids: string[] = [];
  for (const { surface, design, center } of centerArt(rule, faces)) {
    const made = newInlay(newId('floor', layers.map(l => l.id)), `${rule.name}, ${surface.name.split(', ').at(-1)!}`, surface.id, design, center, [Infinity, Infinity], materials, grout);
    materials.push(...made.materials); ids.push(made.layer.id); layers.push({ ...made.layer, ...FLOOR_SHOP, edgeJoint: CENTER_GAP, mortar });
  }
  return { job: { ...job, layers, materials }, layers: ids, gone: old.map(l => l.name) };
}
/** All the drawings seen from above, in one (mm in the room, y down), for a picture before anything is cut. */
export function centerPlan(rule: Rule, faces: Face[]): { box: [number, number, number, number]; cells: { stone: string; ring: Point[] }[] } {
  const from = (s: Surface, p: Point): Point => { const [x, y] = toRoom(s, p); return [x, -y]; }, b = bounds(faces.map(f => f.surface.outline.map(p => from(f.surface, p))));
  return { box: [b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0], cells: centerArt(rule, faces).flatMap(({ surface, design, center }) => design.parts.flatMap(p => p.t === 'shape' ? [{ stone: design.stones[p.s], ring: p.p.map(([x, y]) => from(surface, [center[0] + x * MM_PER_IN, center[1] - y * MM_PER_IN])) }] : [])) };
}

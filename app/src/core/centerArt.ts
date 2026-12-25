// Stone floors for a shower whose drain is in the middle: four slopes that meet in valleys. Each slope is a face of its own, cut and set by itself, so every
// row is drawn to end exactly at a valley, at the same distance from the drain as the row of the slope beside it. The rings then close round the drain, and no
// piece lies across a valley, where it would rock. Made by rule from the pan, as in floorArt.ts; sizes are our own choices.
import { cells, FLOOR_SHOP, lettered, random, type Line } from './floorArt.ts';
import { bounds, offset, subtract, tidy, type Point, type Ring } from './geometry.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { newId, type Job, type Material, type Surface } from './job.ts';
import { newInlay } from './starter.ts';
import { takenByCorners } from './sides.ts';
import { tileable, toRoom, type Vec3 } from './surface.ts';
import { inches, MM_PER_IN } from './units.ts';

/** One slope: its free outline (mm), drain edge first, then the valley, the wall and the other valley. */
export type Face = { surface: Surface; ring: [Point, Point, Point, Point] };
/** Left open along a wall and on each side of a valley. */
export const CENTER_GAP = inches(1 / 16);

/** The four slopes round a drain that `s` belongs to, starting with it. Null for any other floor. */
export function centerFloor(job: Job, s: Surface): Face[] | null {
  const slope = (x: Surface) => x.type === 'floor' && x.wet && x.outline.length === 4 && !x.openings.length, all = job.surfaces.filter(slope);
  if (!slope(s) || all.length < 4) return null;
  const same = (a: Vec3, b: Vec3) => a.every((n, i) => Math.abs(n - b[i]) < 1);
  const round: Surface[] = [s];
  while (round.length < 4) { const last = round.at(-1)!, next = all.find(x => !round.includes(x) && same(toRoom(x, x.outline[0]), toRoom(last, last.outline[1])) && same(toRoom(x, x.outline[3]), toRoom(last, last.outline[2]))); if (!next) return null; round.push(next); }
  if (!same(toRoom(s, s.outline[0]), toRoom(round[3], round[3].outline[1]))) return null;
  const faces: Face[] = [];
  for (const x of round) {
    // Where the tile of a wall or curb stands on it, the floor is that much smaller.
    const inner = tidy(offset(subtract(tileable(x), takenByCorners(job, x)), -CENTER_GAP), 0.2);
    if (inner.length !== 1 || inner[0].holes.length || inner[0].outer.length !== 4) return null;
    const ring = x.outline.map(p => inner[0].outer.reduce((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) < Math.hypot(b[0] - p[0], b[1] - p[1]) ? a : b)) as Face['ring'];
    if (new Set(ring).size !== 4 || depthOf(ring) < inches(9)) return null;
    faces.push({ surface: x, ring });
  }
  return faces;
}
/** How far it is from the drain edge to the wall, straight up the slope. */
const depthOf = ([a, b, c, d]: Ring) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (p: Point) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; return (at(c) + at(d)) / 2; };

/** `lines` says how far out a line lies, 0 at the drain and 1 at the wall, for a place along the slope from valley to valley (0 to 1). At both valleys every slope must say the same. */
type Rule = { id: string; name: string; words: string; stones: Record<string, string>; long: number; ground: string; line: (t: number, u: number, face: number, rows: number) => number; shade: (row: number, rows: number, u: number, face: number) => { stones: string[]; want: number } };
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
];

/** One of them for four slopes: a drawing for each, with its middle on the surface (mm). */
export function centerArt(rule: Rule, faces: Face[]): { surface: Surface; design: InlayDesign; center: Point }[] {
  const depths = faces.map(f => depthOf(f.ring) / MM_PER_IN), few = Math.min(...depths), rows = Math.max(6, Math.min(Math.floor(few / 1.15), Math.round(Math.sqrt(few * Math.max(...depths)) / 1.8)));
  return faces.map(({ surface, ring }, face) => {
    const b = bounds([ring]), center: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], chance = random(31 + face);
    // Inches, y down, 0, 0 in the middle.
    const [d0, d1, w1, w0] = ring.map(([x, y]): Point => [(x - center[0]) / MM_PER_IN, (center[1] - y) / MM_PER_IN]), mix = (p: Point, q: Point, k: number): Point => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    const at = (u: number, t: number) => mix(mix(d0, d1, u), mix(w0, w1, u), t), out = (k: number, u: number) => k <= 0 ? 0 : k >= rows ? 1 : rule.line(k / rows, u, face, rows);
    const turn = Math.sign(d1[0] - d0[0]) || 1, n = Math.max(24, Math.ceil(Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) / 0.5 / 4) * 4);
    const line = (k: number, row: number): Line => Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return { at: at(u, out(k, u)), along: at(u, (row + 0.5) / rows)[0] * turn }; });
    const parts = Array.from({ length: rows }, (_, row) => { const s = rule.shade(row, rows, 0, face); return { row, s }; });
    // Every row has stones of its own, so the rows are made one by one and keep the letters of the row before out of their own.
    const shapes = cells(parts.map(({ row }): [Line, Line] => [line(row, row), line(row + 1, row)]), rule.long, Object.keys(rule.stones), (_, row) => { const { stones, want } = parts[row].s, i = Math.max(0, Math.min(stones.length - 1, Math.round(want + (chance() - 0.5) * 0.5))); return Object.keys(rule.stones).indexOf(stones[i]); }, () => 0.5 + (chance() - 0.5) * 0.9);
    return { surface, center, design: { id: rule.id, canvas: { rect: [Math.round((b.x1 - b.x0) / MM_PER_IN * 1000) / 1000, Math.round((b.y1 - b.y0) / MM_PER_IN * 1000) / 1000] }, sure: 1, ground: 'G', stones: { G: rule.ground, ...lettered(shapes, rule.stones) }, parts: shapes, request: rule.words } };
  });
}

/** Lays one on all four slopes, in place of what is on them. */
export function layCenter(job: Job, rule: Rule, faces: Face[], grout: string): { job: Job; layers: string[]; gone: string[] } {
  const on = new Set(faces.map(f => f.surface.id)), old = job.layers.filter(l => on.has(l.surface)), mortar = old[0]?.mortar ?? null, layers = job.layers.filter(l => !on.has(l.surface)), materials: Material[] = [...job.materials], ids: string[] = [];
  for (const { surface, design, center } of centerArt(rule, faces)) {
    const made = newInlay(newId('floor', layers.map(l => l.id)), `${rule.name}, ${surface.name.split(', ').at(-1)!}`, surface.id, design, center, [Infinity, Infinity], materials, grout);
    materials.push(...made.materials); ids.push(made.layer.id); layers.push({ ...made.layer, ...FLOOR_SHOP, edgeJoint: CENTER_GAP, mortar });
  }
  return { job: { ...job, layers, materials }, layers: ids, gone: old.map(l => l.name) };
}
/** All four drawings seen from above, in one (mm in the room, y down), for a picture before anything is cut. */
export function centerPlan(rule: Rule, faces: Face[]): { box: [number, number, number, number]; cells: { stone: string; ring: Point[] }[] } {
  const from = (s: Surface, p: Point): Point => { const [x, y] = toRoom(s, p); return [x, -y]; }, b = bounds(faces.map(f => f.surface.outline.map(p => from(f.surface, p))));
  return { box: [b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0], cells: centerArt(rule, faces).flatMap(({ surface, design, center }) => design.parts.flatMap(p => p.t === 'shape' ? [{ stone: design.stones[p.s], ring: p.p.map(([x, y]) => from(surface, [center[0] + x * MM_PER_IN, center[1] - y * MM_PER_IN])) }] : [])) };
}

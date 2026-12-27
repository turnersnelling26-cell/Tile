// A whole wall as one picture made of the tile that is laid there: which color each tile has follows from where it lies. Nothing is cut or painted. Shades, waves, suns, hills and drifts of
// color come from formulas (formula.ts) and lines, and end as single tiles of the layer, so buying list, sheets and pictures count them like any other.
import { FormulaError, readFormula, type Formula } from './formula.ts';
import { bounds, type Point, type Ring } from './geometry.ts';
import type { FieldLayer, Job, Surface } from './job.ts';
import { layoutSurface, type Piece } from './layout.ts';
import { onlyFitting, sameFace } from './mix.ts';
import { chance } from './patterns.ts';
import { toRoom, type Vec3 } from './surface.ts';

export type Shape = { line: Point[] } | { area: Point[] };
export type Paint = {
  /** Only where this is more than 0. Between 0 and 1 it is the chance of each tile, so an edge can drift apart. */ where?: string;
  /** 0 is the first of `tiles`, 1 the last. */ tone?: string;
  /** Ids of materials, from tone 0 to tone 1. */ tiles: string[];
  /** How far neighbors in the row of tiles mingle: 0 is clean steps, 1 an even passage, 2 and more lively. */ spread?: number;
  seed?: number;
};
export type Composition = {
  /** Walls that stand side by side, from left to right as one sees them: the picture runs on round their corners. */ surfaces: string[];
  /** Others, such as the inside of a niche, that take the color the picture has where they lie. */ along?: string[];
  shapes?: Record<string, Shape>; paint: Paint[]; /** mm in one of the units the formulas count in. */ unit: number;
};
export type Composed = { job: Job; tiles: { id: string; count: number }[]; size: [number, number]; said: string[] };
export class ComposeError extends Error {}

export const NAMES = ['x', 'y', 'w', 'h', 'wall', 'lean', 'r'] as const;
export const SHAPED = ['above', 'to', 'along', 'inside'] as const;
/** Steps between two points of a line, which becomes a smooth curve through all of them (Catmull-Rom). */
const STEPS = 12;
export function smoothLine(p: Point[], closed = false): Point[] {
  if (p.length < 3) return p;
  const n = p.length, get = (i: number): Point => closed ? p[(i + n) % n] : p[Math.min(n - 1, Math.max(0, i))], out: Point[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)]; for (let s = 0; s < STEPS; s++) { const t = s / STEPS; out.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)) as Point); } }
  if (!closed) out.push(p[n - 1]); return out;
}
/** Distance to a line, and how far along it the nearest point is (0 to 1). */
function near(line: Point[], [x, y]: Point): { far: number; along: number } {
  let best = Infinity, at = 0, run = 0;
  for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1], dx = line[i][0] - ax, dy = line[i][1] - ay, long = Math.hypot(dx, dy), t = long ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / long ** 2)) : 0, d = Math.hypot(x - ax - dx * t, y - ay - dy * t); if (d < best) { best = d; at = run + long * t; } run += long; }
  return { far: best, along: run ? at / run : 0 };
}
/** How far a point is above a line (below is less than 0), as the line runs from left to right; past its ends it goes on level. */
function above(line: Point[], [x, y]: Point): number {
  let last = line[0]; if (x <= last[0]) return y - last[1];
  for (const p of line) { if (p[0] >= x && p[0] > last[0]) return y - (last[1] + (p[1] - last[1]) * (x - last[0]) / (p[0] - last[0])); if (p[0] > last[0]) last = p; }
  return y - last[1];
}
const within = (ring: Point[], [x, y]: Point) => ring.reduce((n, [ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !n : n; }, false);

const middle = (r: Ring): Point => { const b = bounds([r]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
/** The way a tile points, 0 to 180 degrees from level: how the leaning tiles of a herringbone, or the three sides of a cube, are told apart. */
function leanOf(r: Ring): number { let far = -1, deg = 0; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const dx = r[j][0] - r[i][0], dy = r[j][1] - r[i][1], d = Math.hypot(dx, dy); if (d > far + 0.01) { far = d; deg = Math.atan2(dy, dx) * 180 / Math.PI; } } return Math.round(((deg % 180) + 180) % 180) % 180; }
/** The long way of rectangles is a side, not the diagonal. */
const lean = (p: Piece): number => { if (p.material.shape !== 'rectangle') return leanOf(p.whole); const [a, b, c] = p.whole, ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), [q, s] = ab >= bc ? [a, b] : [b, c]; return Math.round(((Math.atan2(s[1] - q[1], s[0] - q[0]) * 180 / Math.PI) % 180 + 180) % 180) % 180; };

export function compose(job: Job, c: Composition): Composed {
  const find = (id: string) => { const m = job.materials.find(m => m.id === id); if (!m) throw new ComposeError(`There is no tile “${id}” in this job.`); return m; }, surface = (id: string): Surface => { const s = job.surfaces.find(s => s.id === id); if (!s) throw new ComposeError(`There is no surface “${id}”. There is: ${job.surfaces.map(s => s.id).join(', ')}.`); return s; };
  if (!c.surfaces.length) throw new ComposeError('Name the walls, from left to right.');
  const walls = c.surfaces.map(surface), boxes = walls.map(s => bounds([s.outline])), foot = Math.min(...walls.map((s, i) => toRoom(s, [0, boxes[i].y0])[2])), flat = walls.every(s => Math.abs(Math.sin(s.place.tiltDeg * Math.PI / 180)) < 0.5);
  const starts = boxes.map((_, i) => boxes.slice(0, i).reduce((n, b) => n + b.x1 - b.x0, 0)), ups = walls.map((s, i) => flat ? -boxes[i].y0 : toRoom(s, [0, 0])[2] - foot);
  const w = starts.at(-1)! + boxes.at(-1)!.x1 - boxes.at(-1)!.x0, h = Math.max(...boxes.map((b, i) => b.y1 + ups[i]));
  const onWall = (i: number, [x, y]: Point): Point => [x - boxes[i].x0 + starts[i], y + ups[i]];
  /** Where a point of the room falls on the nearest of the walls, square to it. */
  const cast = (p: Vec3): { at: Point; wall: number } => {
    let best = Infinity, out = { at: [0, 0] as Point, wall: 0 };
    walls.forEach((s, i) => { const o = toRoom(s, [0, 0]), ax = toRoom(s, [1, 0]).map((v, k) => v - o[k]), ay = toRoom(s, [0, 1]).map((v, k) => v - o[k]), n = toRoom(s, [0, 0], 1).map((v, k) => v - o[k]), d = p.map((v, k) => v - o[k]), dot = (a: number[]) => a.reduce((t, v, k) => t + v * d[k], 0), u = dot(ax), v = dot(ay), b = boxes[i], out1 = Math.max(0, b.x0 - u, u - b.x1) + Math.max(0, b.y0 - v, v - b.y1), far = Math.abs(dot(n)) + 3 * out1; if (far < best) { best = far; out = { at: onWall(i, [u, v]), wall: i }; } });
    return out;
  };
  const shapes = Object.fromEntries(Object.entries(c.shapes ?? {}).map(([k, s]) => { const closed = 'area' in s, p = closed ? s.area : s.line; if (p.length < (closed ? 3 : 2)) throw new ComposeError(`The shape “${k}” needs at least ${closed ? 3 : 2} points.`); const line = smoothLine(p, closed); return [k, { closed, line: closed ? [...line, line[0]] : line }]; }));
  const read = (t: string): Formula => { try { return readFormula(t, NAMES, Object.keys(shapes), SHAPED); } catch (e) { if (e instanceof FormulaError) throw new ComposeError(e.message); throw e; } };
  const steps = c.paint.map((p, i) => { if (!p.tiles.length) throw new ComposeError('Every step of the paint needs at least one tile.'); return { where: p.where === undefined ? null : read(p.where), tone: read(p.tone ?? '0'), tiles: p.tiles.map(find), spread: p.spread ?? 1, seed: p.seed ?? 7 * i + 1 }; });
  const count = new Map<string, number>(), said: string[] = [], used = new Set<string>(), layers = new Map<string, FieldLayer>();
  for (const id of [...c.surfaces, ...c.along ?? []]) {
    const s = surface(id), wall = c.surfaces.indexOf(id), mine = job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === id); if (!mine.length) { said.push(`${s.name}: no field tile is laid there, so it was left out.`); continue; }
    const plain = { ...job, layers: job.layers.map(l => mine.includes(l as FieldLayer) ? { ...l, swaps: [], mix: null } as FieldLayer : l) }, laid = layoutSurface(plain, id);
    for (const l of laid.layers) {
      if (l.layer.type !== 'field') continue; const swaps: FieldLayer['swaps'] = [], seen = new Set<string>();
      for (const p of l.pieces) {
        if (seen.has(p.tile)) continue; seen.add(p.tile);
        const m = middle(p.whole), { at, wall: i } = wall >= 0 ? { at: onWall(wall, m), wall } : cast(toRoom(s, m)), [x, y] = at.map(v => v / c.unit), key = `${id}/${p.tile}`;
        const scope = { names: { x, y, w: w / c.unit, h: h / c.unit, wall: i, lean: lean(p), r: chance(key, 991) }, shaped: { above: (k: string) => above(shapes[k].line, [x, y]), to: (k: string) => near(shapes[k].line, [x, y]).far, along: (k: string) => near(shapes[k].line, [x, y]).along, inside: (k: string) => +within(shapes[k].line, [x, y]) } };
        let now = p.material;
        for (const [n, st] of steps.entries()) {
          const fits = st.tiles.filter(t => sameFace(t, p.material)); if (!fits.length) continue;
          if (st.where) { const v = st.where(scope); if (!(v > 0) || v < 1 && chance(key, st.seed + 5000 + n) >= v) continue; }
          const t = st.tone(scope); if (!Number.isFinite(t)) throw new ComposeError(`A tone gave no number at ${x.toFixed(1)} across, ${y.toFixed(1)} up.`);
          const step = Math.floor(Math.min(1, Math.max(0, t)) * (fits.length - 1) + 0.5 + (chance(key, st.seed) - 0.5) * st.spread); now = fits[Math.min(fits.length - 1, Math.max(0, step))];
        }
        used.add(now.id); count.set(now.id, (count.get(now.id) ?? 0) + 1); if (now.id !== p.material.id) swaps.push({ tile: p.tile, material: now.id });
      }
      layers.set(l.layer.id, onlyFitting({ ...l.layer, mix: null, swaps }, find));
    }
  }
  if (!layers.size) throw new ComposeError('No field tile is laid on these walls yet. Lay it first, with the shape and pattern of the design.');
  const lost = [...new Set(steps.flatMap(s => s.tiles))].filter(m => !used.has(m.id)); if (lost.length) said.push(`Not used anywhere: ${lost.map(m => m.name).join('; ')}. It has another size or shape than the tile laid there, or its tone never comes.`);
  return { job: { ...job, layers: job.layers.map(l => layers.get(l.id) ?? l) }, size: [w, h], tiles: [...count].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, count })), said };
}

// A whole wall as one picture made of the tile that is laid there: which color each tile has follows from where it lies. Nothing is cut or painted. Shades, waves, suns, hills and drifts of
// color come from formulas (formula.ts) and lines, and end as single tiles of the layer, so buying list, sheets and pictures count them like any other. Tile with a pattern on its face can also be
// turned, tile by tile, by an arrangement with a name or a formula. What was asked for is kept in the job (`composed`), so it can be worked out again when the job has changed.
import { FormulaError, readFormula, type Formula, type Scope } from './formula.ts';
import { bounds, type Point, type Ring } from './geometry.ts';
import type { FieldLayer, Job, Material, Recipe, Surface } from './job.ts';
import { layoutSurface, type Piece } from './layout.ts';
import { onlyFitting, sameFace, stepSize } from './mix.ts';
import { hasFace, turnsOf } from './motifs.ts';
import { chance, evenOffset } from './patterns.ts';
import { toRoom, type Vec3 } from './surface.ts';

export type Shape = { line: Point[] } | { area: Point[] };
export type Paint = {
  /** Only where this is more than 0. Between 0 and 1 it is the chance of each tile, so an edge can drift apart. */ where?: string;
  /** 0 is the first of `tiles`, 1 the last. */ tone?: string;
  /** Ids of materials, from tone 0 to tone 1. */ tiles: string[];
  /** How far neighbors in the row of tiles mingle: 0 is clean steps, 1 an even passage, 2 and more lively. */ spread?: number;
  seed?: number;
};
/** One step of turning. Later ones lie over earlier ones; a tile that none reaches lies as the pattern lays it. */
export type Turning = { /** A name of WAYS, or a formula: how many of the smallest turns of the tile, counterclockwise. */ turn: string; /** As in Paint. */ where?: string; seed?: number };
export type Composition = {
  /** Walls that stand side by side, from left to right as one sees them: the picture runs on round their corners. */ surfaces: string[];
  /** Others, such as the inside of a niche, that take the color the picture has where they lie. */ along?: string[];
  shapes?: Record<string, Shape>; /** Short names for materials, which the paint may use in place of their ids. */ tiles?: Record<string, string>; /** None: colors stay as they are. */ paint: Paint[]; /** Left out: turns stay as they are. */ turn?: Turning[]; /** mm in one of the units the formulas count in. */ unit: number;
};
export type Composed = { job: Job; tiles: { id: string; count: number }[]; /** How many tiles lie otherwise than the pattern lays them; null where nothing was asked about it. */ turned: number | null; size: [number, number]; /** The tile nearest to the middle of it all, in the units and names of the formulas, for figures that are alike on both sides. */ center: { x: number; y: number; col: number; row: number } | null; said: string[] };
export class ComposeError extends Error {}

export const NAMES = ['x', 'y', 'w', 'h', 'wall', 'lean', 'r', 'col', 'row'] as const;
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
export function near(line: Point[], [x, y]: Point): { far: number; along: number } {
  let best = Infinity, at = 0, run = 0;
  for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1], dx = line[i][0] - ax, dy = line[i][1] - ay, long = Math.hypot(dx, dy), t = long ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / long ** 2)) : 0, d = Math.hypot(x - ax - dx * t, y - ay - dy * t); if (d < best) { best = d; at = run + long * t; } run += long; }
  return { far: best, along: run ? at / run : 0 };
}
/** How far a point is above a line (below is less than 0), as the line runs from left to right; past its ends it goes on level. */
export function above(line: Point[], [x, y]: Point): number {
  let last = line[0]; if (x <= last[0]) return y - last[1];
  for (const p of line) { if (p[0] >= x && p[0] > last[0]) return y - (last[1] + (p[1] - last[1]) * (x - last[0]) / (p[0] - last[0])); if (p[0] > last[0]) last = p; }
  return y - last[1];
}
export const within = (ring: Point[], [x, y]: Point) => ring.reduce((n, [ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !n : n; }, false);

export const middle = (r: Ring): Point => { const b = bounds([r]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
/** The way a tile points, 0 to 180 degrees from level: how the leaning tiles of a herringbone, or the three sides of a cube, are told apart. */
function leanOf(r: Ring): number { let far = -1, deg = 0; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const dx = r[j][0] - r[i][0], dy = r[j][1] - r[i][1], d = Math.hypot(dx, dy); if (d > far + 0.01) { far = d; deg = Math.atan2(dy, dx) * 180 / Math.PI; } } return Math.round(((deg % 180) + 180) % 180) % 180; }
/** The long way of rectangles is a side, not the diagonal. */
export const lean = (p: Piece): number => { if (p.material.shape !== 'rectangle') return leanOf(p.whole); const [a, b, c] = p.whole, ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), [q, s] = ab >= bc ? [a, b] : [b, c]; return Math.round(((Math.atan2(s[1] - q[1], s[0] - q[0]) * 180 / Math.PI) % 180 + 180) % 180) % 180; };

// ---- Turning ----
const odd = (n: number) => Math.abs(n) % 2 === 1, mod = (a: number, n: number) => ((a % n) + n) % n;
/** The corner of a square that the second color of its motif goes to, by column and row: 0 lower left, then counterclockwise. In all of these but `scales` and `pinwheel`, tile that has one color along the
 *  two sides at that corner and another along the other two (half and half, quarter circle) meets its own color across every joint: the side changes from tile to tile along each row and each column. */
const to = (right: boolean, up: boolean): number => up ? right ? 2 : 3 : right ? 1 : 0;
const CORNERS: Record<string, (c: number, r: number) => number> = {
  circles: (c, r) => to(!odd(c), !odd(r)), bubbles: (c, r) => to(!odd(c), !odd(r + Math.floor(c / 2))), zigzag: (c, r) => to(!odd(c + r), odd(r)), scales: (c, r) => to(!odd(c + r), false), diagonal: (c, r) => to(!odd(c + r), !odd(c + r)),
  pinwheel: (c, r) => mod(1 + (odd(r) ? odd(c) ? 2 : 3 : odd(c) ? 1 : 0), 4),
};
/** Hexagons in three kinds, so that no two of a kind touch. Round the lowest point of each of kind 0 lie one of each, 1 and 2 following counterclockwise. */
const third = (c: number, r: number) => mod(c - Math.floor(r / 2) - r, 3);
/** Hexagons in flowers of seven that fill the wall: null for the middle of one, else the way from the middle to this one, in steps of 60 degrees from the right. */
function petal(c: number, r: number): number | null { const a = c - Math.floor(r / 2), way = mod(a + 3 * r, 7); return way === 0 ? null : [0, 0, 2, 1, 4, 5, 3][way]; }
type Place = { c: number; r: number; /** How many turns the tile has. */ n: number; key: string; seed: number; m: Material; type: string };
type Way = { says: string; for: string; step: (p: Place) => number | null };
/** Squares whose middles lie in straight rows and columns. */
const lined = (p: Place) => p.n === 4 && ['grid', 'octagon-dot', 'star-cross'].includes(p.type), hexes = (p: Place) => p.n === 6 && p.type === 'hexagon';
/** The corner a motif has its second color at, as it is drawn (motifs.ts). */
const cornerOf = (m: Material) => m.motif?.kind === 'half' ? 1 : 0;
const cornered = (name: string) => (p: Place) => lined(p) ? mod(CORNERS[name](p.c, p.r) - cornerOf(p.m), 4) : null, half = (yes: (p: Place) => boolean) => (p: Place) => p.n % 2 ? null : yes(p) ? p.n / 2 : 0;
const SQUARE = 'square tile in straight rows (grid)', circles = (p: Place) => hexes(p) ? 2 * third(p.c, p.r) : cornered('circles')(p), zigzag = cornered('zigzag');
/** Arrangements by name. `step` is null for tile it does not work with. */
export const WAYS: Record<string, Way> = {
  circles: { says: 'full circles of four quarter circles (three on hexagons)', for: `${SQUARE} and hexagons`, step: circles }, diamonds: { says: 'the same rule with half-and-half: diamonds; with slanted stripes nested diamonds', for: SQUARE, step: cornered('circles') },
  bubbles: { says: 'circles or diamonds with every other column of them moved half way up', for: SQUARE, step: cornered('bubbles') },
  waves: { says: 'level bands with scalloped edges, from quarter circles', for: SQUARE, step: zigzag }, zigzag: { says: 'level zigzag bands, from half-and-half or slanted stripes', for: SQUARE, step: zigzag },
  scales: { says: 'rows of half circles like fish scales, or rows of peaks', for: SQUARE, step: cornered('scales') }, pinwheel: { says: 'sails round the middle of every four tiles (three hexagons)', for: `${SQUARE} and hexagons`, step: p => hexes(p) ? 2 * third(p.c, p.r) : cornered('pinwheel')(p) },
  diagonal: { says: 'bands that run down to the right; on rectangles with half-and-half they climb', for: `${SQUARE} and rectangles in a grid`, step: p => p.n === 2 && p.type === 'grid' ? +odd(p.c + p.r) : cornered('diagonal')(p) },
  weave: { says: 'every other tile a quarter turn, for stripes and veined stone', for: 'square tile', step: p => p.n === 4 ? +odd(p.c + p.r) : null }, flowers: { says: 'six hexagons that face the one in their middle', for: 'hexagons', step: p => !hexes(p) ? null : petal(p.c, p.r) === null ? 0 : (petal(p.c, p.r)! + 3) % 6 },
  alternate: { says: 'every other tile upside down', for: 'any tile with a half turn, such as rectangles', step: half(p => odd(p.c + p.r)) }, rows: { says: 'every other row upside down: half circles become full ones', for: 'the same', step: half(p => odd(p.r)) }, columns: { says: 'every other column upside down', for: 'the same', step: half(p => odd(p.c)) },
  random: { says: 'each by chance', for: 'any tile that can be turned', step: p => Math.floor(chance(p.key, p.seed + 7000) * p.n) }, 'one-way': { says: 'all as the pattern lays them; takes turns back', for: 'any tile', step: () => 0 },
};
/** Row and column of a tile, from its name in the pattern. Herringbone names its steps first. */
export const placeOf = (l: FieldLayer, key: string): [number, number] => { const [a, b] = key.split(':').map(Number); return /herringbone/.test(l.pattern.type) ? [b, a] : [a, b]; };

/** The way from the middle of a tile to those of its neighbors (mm on the surface), with the columns and rows that lie between. Patterns whose tiles are not all alike, such as herringbone, have no such steps:
 *  there it is about one tile to six sides. */
export function besides(l: FieldLayer, m: Material): { by: Point; col: number; row: number }[] {
  const p = l.pattern, [w, h] = stepSize(p, m, l.joint).map(n => n + l.joint), six = (across: number, up: number): Point[] => [[across, 0], [across / 2, up], [-across / 2, up]], half = ((p.type === 'running-bond' ? evenOffset(p.offset) : 0.5) % 1 + 1) % 1;
  let step: [number, number] = [w, h], some: Point[];
  if (p.type === 'grid' || p.type === 'running-bond' && !half) some = [[w, 0], [0, h]];
  else if (p.type === 'running-bond' || p.type === 'random-bond') some = [[w, 0], [half * w, h], [(half - 1) * w, h]];
  else if (p.type === 'hexagon') { step = [w, w * Math.sqrt(3) / 2]; some = six(...step); }
  else if (p.type === 'round' || p.type === 'picket' || p.type === 'fish-scale') some = six(w, h);
  else if (p.type === 'diamond' || p.type === 'lantern') some = six(w, h).slice(1);
  else { const one = Math.sqrt((m.size[0] + l.joint) * (m.size[1] + l.joint)); some = six(one, one * Math.sqrt(3) / 2); }
  const a = l.rotationDeg * Math.PI / 180, [cos, sin] = [Math.cos(a), Math.sin(a)];
  return some.flatMap(([x, y]) => [1, -1].map(k => ({ by: [k * (x * cos - y * sin), k * (x * sin + y * cos)] as Point, col: k * x / step[0], row: k * y / step[1] })));
}

/** Patterns without even steps: columns and rows say nothing there about places. */
const UNEVEN = ['random-bond', 'pebble', 'four-sizes', 'courses', 'basketweave', 'basketweave-dot'];
export type Steps = { /** From the middle of a tile to that of the same tile one column on, and one row on (mm on the surface). */ col: Point; row: Point; /** How far every other row lies aside of that, or each row further than the last, for rows of bricks that are not moved by half. */ aside: number; every: boolean; /** Tiles of one column and row that lie otherwise, such as the two legs of a herringbone: the way they point, and how far from the first. */ legs: { lean: number; by: Point }[]; /** The way the first of them points. */ lean: number };
const mean = (all: Point[]): Point => [0, 1].map(k => all.reduce((t, p) => t + p[k], 0) / all.length) as Point;
/** How far apart columns and rows lie, read off the tile as it is laid. Null where there are no even steps, or too few tiles to see them. */
export function stepsOf(job: Job, l: FieldLayer): Steps | null {
  if (UNEVEN.includes(l.pattern.type)) return null;
  type At = { r: number; c: number; kind: string; m: Point; lean: number }; const at = new Map<string, At>(), key = (r: number, c: number, kind: string) => `${r}:${c}:${kind}`;
  for (const p of layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.pieces ?? []) { const [r, c] = placeOf(l, p.tile), kind = p.tile.split(':').slice(2).join(':'); at.set(key(r, c, kind), { r, c, kind, m: middle(p.whole), lean: lean(p) }); }
  const all = [...at.values()], by = (r: number, c: number): Point[] => all.flatMap(a => { const b = at.get(key(a.r + r, a.c + c, a.kind)); return b ? [[b.m[0] - a.m[0], b.m[1] - a.m[1]] as Point] : []; });
  const cols = by(0, 1), rows = by(1, 0), twice = by(2, 0); if (!cols.length || !rows.length) return null;
  const col = mean(cols), two = twice.length ? mean(twice) : null, one = rows[0];
  let row = two ? [two[0] / 2, two[1] / 2] as Point : mean(rows), aside = two ? Math.hypot(one[0] - row[0], one[1] - row[1]) : 0, every = false;
  if (l.pattern.type === 'running-bond') { const wide = Math.hypot(...col), part = (evenOffset(l.pattern.offset) % 1 + 1) % 1, high = stepSize(l.pattern, job.materials.find(m => m.id === l.material)!, l.joint)[1] + l.joint; row = [-col[1] / wide * high, col[0] / wide * high]; aside = part * wide; every = Math.abs(part - 0.5) > 0.005; }
  if (aside < 0.05) aside = 0;
  const first = all.find(a => /^(|0|flat|flat:0)$/.test(a.kind)), kinds = first ? [...new Set(all.map(a => a.kind))].filter(k => k !== first.kind) : [];
  const legs = !first || kinds.length > 2 || first.kind === '0' && l.pattern.type !== 'cubes' ? [] : kinds.flatMap(k => { const pair = all.flatMap(a => { const b = a.kind === first.kind && at.get(key(a.r, a.c, k)); return b ? [{ by: [b.m[0] - a.m[0], b.m[1] - a.m[1]] as Point, lean: b.lean }] : []; })[0]; return pair ? [pair] : []; });
  return { col, row, aside, every, legs, lean: first?.lean ?? 0 };
}
/** The steps in words, short: what a formula with x, y, col or row needs. */
export function stepsWords(job: Job, l: FieldLayer, unit: number): string | null {
  const s = stepsOf(job, l); if (!s) return null;
  const n = (v: number) => `${+(Math.abs(v) / unit).toFixed(2)}`, some = (v: number) => Math.abs(v) / unit >= 0.005, way = ([x, y]: Point) => [some(x) && `x ${x > 0 ? '+' : '-'} ${n(x)}`, some(y) && `y ${y > 0 ? '+' : '-'} ${n(y)}`].filter(Boolean).join(', ') || 'the same place';
  const row = `${way(s.row)}${s.aside ? s.every ? ` and ${n(s.aside)} aside, further with each row` : `, every other row ${n(s.aside)} aside` : ''}`, herring = /herringbone/.test(l.pattern.type), chevron = l.pattern.type === 'chevron';
  const upright = herring && Math.abs(s.col[1]) < 1 && some(s.col[0]);
  return `Steps, middle to middle${unit === 1 ? ' in mm' : ' in inches'}: col + 1 is ${way(s.col)}, row + 1 is ${row}.${upright ? ` Upright columns are ${n(s.col[0] / 2)} wide and lean to one side and the other by turns.` : chevron ? ' Every other column leans the other way.' : ''}${s.legs.length ? ` In one col and row, ${s.legs.map(g => `the tile${g.lean === s.lean ? ' between them' : ` of lean ${g.lean}`} lies at ${way(g.by)}`).join(' and ')} from that of lean ${s.lean}.` : ''}`;
}

/** Where the middle lies among the columns, in words. `size` and `at` in the units of the formulas. */
export function middleWords(job: Job, l: FieldLayer | undefined, { x, y, col, row }: NonNullable<Composed['center']>, [w, h]: [number, number], unit: number): string {
  const n = (v: number) => +v.toFixed(2), from = (c: number) => c < 0 ? `col + ${n(-c)}` : `col - ${n(c)}`, wide = l && stepsOf(job, l)?.col, step = wide && Math.abs(wide[0]) > Math.abs(wide[1]) ? Math.abs(wide[0]) / unit : null, off = step ? (w / 2 - x) / step : 0, joint = Math.abs(Math.abs(off) - 0.5) < 0.05;
  return `The middle is x ${n(w / 2)}, y ${n(h / 2)}; the tile nearest the middle: x ${n(x)}, y ${n(y)}, col ${col}, row ${row}. A figure that is alike on both sides counts from there: ${joint ? `in this row the middle is the joint beside col ${col}, so abs(${from(col + Math.sign(off) / 2)}), or abs(x - w / 2) in every row` : `abs(${from(col)})${Math.abs(off) > 0.05 ? `, which is ${n(Math.abs(w / 2 - x))} off the middle` : ''}`}. move_tile with “center_on” brings a tile exactly to the middle, or finds the best cuts that keep it alike on both sides (“best”).`;
}

export function compose(job: Job, c: Composition): Composed {
  if (!c.paint.length && !c.turn) throw new ComposeError('Say what goes where with “paint”, or how the tiles lie with “turn”.');
  const find = (id: string) => { const m = job.materials.find(m => m.id === id); if (!m) throw new ComposeError(`There is no tile “${id}” in this job.${c.tiles && Object.values(c.tiles).includes(id) ? ` It was called “${Object.keys(c.tiles).find(k => c.tiles![k] === id)}”: give another with “tiles”.` : c.tiles && Object.keys(c.tiles).length ? ` Names given here: ${Object.keys(c.tiles).join(', ')}.` : ''}`); return m; }, surface = (id: string): Surface => { const s = job.surfaces.find(s => s.id === id); if (!s) throw new ComposeError(`There is no surface “${id}”. There is: ${job.surfaces.map(s => s.id).join(', ')}.`); return s; };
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
  const steps = c.paint.map((p, i) => { if (!p.tiles.length) throw new ComposeError('Every step of the paint needs at least one tile.'); return { where: p.where === undefined ? null : read(p.where), tone: read(p.tone ?? '0'), tiles: p.tiles.map(k => find(c.tiles && Object.hasOwn(c.tiles, k) ? c.tiles[k] : k)), spread: p.spread ?? 1, seed: p.seed ?? 7 * i + 1 }; });
  const turns = c.turn?.map((t, i) => { const way = Object.hasOwn(WAYS, t.turn.trim()) ? WAYS[t.turn.trim()] : null; if (!way && /^\s*[a-z]+(-[a-z]+)*\s*$/i.test(t.turn) && !(NAMES as readonly string[]).includes(t.turn.trim())) throw new ComposeError(`There is no arrangement “${t.turn}”. There is: ${Object.keys(WAYS).join(', ')}; or a formula such as "mod(col + row, 2)".`); return { ...t, way, name: t.turn.trim(), formula: way ? null : read(t.turn), where: t.where === undefined ? null : read(t.where), seed: t.seed ?? 11 * i + 3, fits: false }; }) ?? null;
  let turned = 0, faces = false, stiff: { layer: FieldLayer; m: Material; type: string; n: number } | null = null, first: { at: Point; step: [number, number]; type: string } | null = null;
  let center: Composed['center'] = null, off = Infinity;
  const count = new Map<string, number>(), said: string[] = [], used = new Set<string>(), layers = new Map<string, FieldLayer>();
  for (const id of [...c.surfaces, ...c.along ?? []]) {
    const s = surface(id), wall = c.surfaces.indexOf(id), mine = job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === id); if (!mine.length) { said.push(`${s.name}: no field tile is laid there, so it was left out.`); continue; }
    const plain = { ...job, layers: job.layers.map(l => steps.length && mine.includes(l as FieldLayer) ? { ...l, swaps: [], mix: null } as FieldLayer : l) };
    // A layer that ends along its own tiles (drift.ts) is colored as if all of it lay there, so that tiles that come back have their color.
    const every = (l: FieldLayer) => layoutSurface({ ...plain, layers: plain.layers.map(x => { if (x !== l) return x; const { kept, ...more } = l; return { ...more, region: kept!.region }; }) }, id).layers.find(x => x.layer.id === l.id)!.pieces, laid = layoutSurface(plain, id).layers.map(x => x.layer.type === 'field' && x.layer.kept ? { ...x, pieces: every(x.layer) } : x);
    for (const l of laid) {
      if (l.layer.type !== 'field') continue; const swaps: FieldLayer['swaps'] = [], lie: NonNullable<FieldLayer['turns']> = [], seen = new Set<string>(), gone = new Set(l.layer.kept?.omit), base = find(l.layer.material), sides = besides(l.layer, base), figured = [base, ...steps.flatMap(t => t.tiles), ...l.pieces.map(p => p.material)].some(hasFace), flat0 = !l.layer.rotationDeg;
      // Columns and rows are counted on from wall to wall, from where the pattern of each starts, so that an arrangement goes on round the corner.
      const start = wall >= 0 ? onWall(wall, l.layer.origin) : cast(toRoom(s, l.layer.origin)).at, step = stepSize(l.layer.pattern, base, l.layer.joint).map(n => n + l.layer.joint) as [number, number], type = l.layer.pattern.type; if (!first && flat0) first = { at: start, step, type };
      const on = first && flat0 && first.type === type && step.every((n, k) => Math.abs(n - first!.step[k]) < 1) ? step.map((n, k) => Math.round((start[k] - first!.at[k]) / n)) : [0, 0];
      for (const p of l.pieces) {
        if (seen.has(p.tile)) continue; seen.add(p.tile);
        const m = middle(p.whole), placed = (q: Point) => wall >= 0 ? { at: onWall(wall, q), wall } : cast(toRoom(s, q)), { at, wall: i } = placed(m), [x, y] = at.map(v => v / c.unit), key = `${id}/${p.tile}`, place = placeOf(l.layer, p.tile), row = place[0] + on[1], col = place[1] + on[0];
        const own = { w: w / c.unit, h: h / c.unit, wall: i, lean: lean(p), r: chance(key, 991) }, scopeAt = (x: number, y: number, col: number, row: number): Scope => ({ names: { ...own, x, y, col, row }, shaped: { above: (k: string) => above(shapes[k].line, [x, y]), to: (k: string) => near(shapes[k].line, [x, y]).far, along: (k: string) => near(shapes[k].line, [x, y]).along, inside: (k: string) => +within(shapes[k].line, [x, y]) },
          beside: n => sides.map(t => { const [a, b] = placed([m[0] + n * t.by[0], m[1] + n * t.by[1]]).at; return scopeAt(a / c.unit, b / c.unit, col + n * t.col, row + n * t.row); }) }), scope = scopeAt(x, y, col, row);
        if (p.material.id === l.layer.material) { const far = Math.hypot(x - w / c.unit / 2, y - h / c.unit / 2); if (far < off - 1e-6) { off = far; center = { x, y, col, row }; } }
        let now = p.material;
        for (const [n, st] of steps.entries()) {
          const fits = st.tiles.filter(t => sameFace(t, p.material)); if (!fits.length) continue;
          if (st.where) { const v = st.where(scope); if (!(v > 0) || v < 1 && chance(key, st.seed + 5000 + n) >= v) continue; }
          const t = st.tone(scope); if (!Number.isFinite(t)) throw new ComposeError(`A tone gave no number at ${x.toFixed(1)} across, ${y.toFixed(1)} up.`);
          const step = Math.floor(Math.min(1, Math.max(0, t)) * (fits.length - 1) + 0.5 + (chance(key, st.seed) - 0.5) * st.spread); now = fits[Math.min(fits.length - 1, Math.max(0, step))];
        }
        const there = !gone.has(p.tile); if (there) { used.add(now.id); count.set(now.id, (count.get(now.id) ?? 0) + 1); } if (now.id !== p.material.id) swaps.push({ tile: p.tile, material: now.id });
        if (!turns) continue;
        const deg = turnsOf(now); let lies = 0; if (hasFace(now)) faces = true; else if (figured) continue;
        for (const [n, t] of turns.entries()) {
          const by = t.way ? t.way.step({ c: col, r: row, n: deg.length, key, seed: t.seed, m: now, type }) : deg.length > 1 ? t.formula!(scope) : null; if (by === null) { stiff ??= { layer: l.layer, m: now, type, n: deg.length }; continue; } t.fits = true;
          if (!Number.isFinite(by)) throw new ComposeError(`The turn “${t.turn}” gave no number at ${x.toFixed(1)} across, ${y.toFixed(1)} up.`);
          if (t.where) { const v = t.where(scope); if (!(v > 0) || v < 1 && chance(key, t.seed + 9000 + n) >= v) continue; }
          lies = mod(Math.round(by), deg.length);
        }
        if (lies) { lie.push({ tile: p.tile, turn: deg[lies] }); if (there) turned++; }
      }
      const { turns: had, ...plainly } = l.layer, own = job.layers.find(x => x.id === l.layer.id) as FieldLayer, next: FieldLayer = { ...plainly, ...steps.length ? { mix: null, swaps } : { mix: own.mix, swaps: own.swaps } }, now = turns ? lie : had;
      layers.set(l.layer.id, onlyFitting(now?.length ? { ...next, turns: now } : next, find));
    }
  }
  if (!layers.size) throw new ComposeError('No field tile is laid on these walls yet. Lay it first, with the shape and pattern of the design.');
  const lost = [...new Set(steps.flatMap(s => s.tiles))].filter(m => !used.has(m.id)); if (lost.length) said.push(`Not used anywhere: ${lost.map(m => m.name).join('; ')}. It has another size or shape than the tile laid there, or its tone never comes.`);
  for (const t of turns ?? []) if (!t.fits && stiff) { const { layer, m, type, n } = stiff as { layer: FieldLayer; m: Material; type: string; n: number }, can = Object.keys(WAYS).filter(k => WAYS[k].step({ c: 0, r: 0, n, key: '', seed: 0, m, type }) !== null); throw new ComposeError(`${t.way ? `“${t.name}” is for ${t.way.for}` : 'A turn needs a tile that comes onto itself when turned'}; here lies ${m.name}, ${m.shape}, in ${type} (${layer.surface}). ${n > 1 ? `With it: ${can.join(', ')}, or a formula from 0 to ${n - 1}` : 'It has only one way to lie'}. Or lay another tile or pattern with lay_tile.`); }
  if (turned && !faces) said.push('None of these tiles has a pattern on its face, so turning them shows nothing. Turning is for patterned tile (half-and-half, quarter circle, stripes) and veined stone.');
  if (turns && !turned && turns.some(t => t.way !== WAYS['one-way'])) said.push('No tile came out turned: “turn” or its “where” gives 0 everywhere.');
  const kept = keepRecipe(job, c);
  return { job: { ...job, layers: job.layers.map(l => layers.get(l.id) ?? l), composed: kept }, size: [w, h], center, turned: turns ? turned : null, tiles: [...count].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, count })), said };
}

// ---- The recipe, kept in the job ----
export const covers = (r: { surfaces: string[]; along?: string[] }) => [...r.surfaces, ...r.along ?? []];
/** The recipes with this one last. One that it covers wholly has nothing left to say, and goes. */
function keepRecipe(job: Job, c: Composition): Recipe[] {
  const { surfaces, along, shapes, tiles, paint, turn, unit } = c, mine = covers(c), one = { surfaces, ...along?.length ? { along } : {}, ...shapes && Object.keys(shapes).length ? { shapes } : {}, ...tiles && Object.keys(tiles).length ? { tiles } : {}, paint, ...turn ? { turn } : {}, unit };
  // Steps are written anew without what is not given, so that the job in hand is the one that is read back from its file.
  return [...(job.composed ?? []).filter(r => !covers(r).every(id => mine.includes(id))), JSON.parse(JSON.stringify(one)) as Recipe];
}
const alike = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));
/** The kept recipe that is meant: that of these walls, or the only one there is. */
export function recipeFor(job: Job, surfaces?: string[]): Recipe | null { const all = job.composed ?? []; return surfaces ? all.findLast(r => alike(r.surfaces, surfaces)) ?? null : all.length === 1 ? all[0] : null; }

export type Again = Partial<Omit<Composition, 'unit'>>;
/** Works a composition out again on the job as it is now. Parts that are given take the place of those of the kept recipe; the names of `tiles` are added to those it has. Without any, and without
 *  walls, all that was composed is done again, in the order it was made. */
export function recompose(job: Job, change: Again = {}): Composed {
  const all = job.composed ?? [], names = all.map(r => r.surfaces.join(', ')).join('; '); if (!all.length) throw new ComposeError('Nothing is composed in this job yet, so there is nothing to do again. Give “surfaces” with “paint” or “turn”.');
  const { surfaces, ...parts } = change, some = Object.values(parts).some(v => v !== undefined), was = recipeFor(job, surfaces);
  if (!was && (surfaces || some)) throw new ComposeError(`${surfaces ? `Nothing was composed over ${surfaces.join(', ')} together` : 'More than one composition is kept, so say which with “surfaces”'}. Composed so far: ${names}.`);
  const from = was ? all.indexOf(was) : 0, hit = new Set(was ? covers(was) : []), said: string[] = []; let now = job, out: Composed | null = null;
  // Those made later lie over the one that changes, where they share a surface.
  for (const r of all.slice(from)) {
    const own = !was || r === was; if (!own && !covers(r).some(id => hit.has(id))) continue;
    const next = { ...r, ...Object.fromEntries(Object.entries(own ? parts : {}).filter(([, v]) => v !== undefined)), ...own && change.tiles ? { tiles: { ...(r.tiles ?? {}) as Record<string, string>, ...change.tiles } } : {} } as Composition;
    const gone = covers(next).filter(id => !job.surfaces.some(s => s.id === id)), on = r.surfaces.join(', ');
    if (gone.length) throw new ComposeError(`The composition over ${on} names ${gone.map(id => `“${id}”`).join(' and ')}, which ${gone.length > 1 ? 'are' : 'is'} no longer in the job. Compose again with the surfaces there are: ${job.surfaces.map(s => s.id).join(', ')}.`);
    for (const id of covers(next)) hit.add(id);
    const made: Composed = (() => { try { return compose(now, next); } catch (e) { if (e instanceof ComposeError) throw new ComposeError(`The composition over ${on}: ${e.message}`); throw e; } })();
    now = made.job; said.push(...made.said); out = out && !own ? { ...out as Composed, job: now } : made;
  }
  // What was made again stands in the list where it stood.
  const order = (r: Recipe) => { const i = all.findIndex(x => alike(x.surfaces, r.surfaces)); return i < 0 ? all.length : i; };
  return { ...out!, job: { ...now, composed: [...now.composed ?? []].sort((a, b) => order(a) - order(b)) }, said: [...new Set(said)] };
}

/** Whether the composed walls no longer lie as their recipes would lay them now: since then the tile was moved or laid another way, a wall or niche changed, or single tiles were changed by hand.
 *  Null while nothing is composed; a text where a recipe cannot be worked out any more. */
export function driftedFrom(job: Job): { surfaces: string[]; why: string | null } | null {
  if (!job.composed?.length) return null;
  const all = [...new Set(job.composed.flatMap(covers))], lies = (j: Job) => new Map(j.layers.filter((l): l is FieldLayer => l.type === 'field' && all.includes(l.surface)).map(l =>
    [l.id, JSON.stringify([l.material, l.mix, [...l.swaps].sort((a, b) => a.tile < b.tile ? -1 : 1).map(s => [s.tile, s.material]), [...l.turns ?? []].sort((a, b) => a.tile < b.tile ? -1 : 1).map(t => [t.tile, t.turn])])]));
  try {
    const now = lies(job), then = lies(recompose(job).job), other = job.layers.filter(l => now.has(l.id) && now.get(l.id) !== then.get(l.id));
    return { surfaces: [...new Set(other.map(l => l.surface))], why: null };
  } catch (e) { if (e instanceof ComposeError) return { surfaces: all, why: e.message }; throw e; }
}

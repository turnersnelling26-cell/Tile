// Patterns on the face of single tiles, all drawn here from plain geometry: what a maker's word for a design ("half moon", "sun", "leaf") names is a kind of pattern, and we draw our own of
// that kind. Never after a maker's picture. A motif is flat shapes in one tile, so any color can change and a cut shows where it goes through. Needs no browser.
//
// A motif is drawn in the tile's own frame: middle at 0 0, y up, in mm, long side level. Turn 0 of `half` has its second color at the lower right, of `quarter` round the lower left corner.
import { area, bounds, intersect, poly, rect, rotate, subtract, type Point, type Poly, type Ring } from './geometry.ts';
import type { Material } from './job.ts';

/** The turns that bring a tile onto itself (degrees, counterclockwise), 0 first. */
export function turnsOf(m: Pick<Material, 'shape' | 'size'>): number[] {
  const every = m.shape === 'hexagon' ? 60 : m.shape === 'triangle' ? 120 : ['rectangle', 'star', 'cross'].includes(m.shape) && Math.abs(m.size[0] - m.size[1]) <= 1 ? 90 : m.shape === 'round' ? 45 : ['rectangle', 'diamond', 'picket', 'lantern'].includes(m.shape) ? 180 : 360;
  return Array.from({ length: 360 / every }, (_, i) => i * every);
}

/** A shape in one of the colors after the first, which is the ground. Later ones lie on top; what hangs over the edge is cut off. */
type Part = { c: number; ring: Ring };
/** `w` and `h` of the tile, `r` how far its middle is from its nearest side, `hex` for a hexagon with corners at 0, 60 … degrees. */
type Face = { w: number; h: number; r: number; hex: boolean };
type Kind = { name: string; /** What it makes when tiles are turned or repeat. */ joins: string; colors: 2 | 3; /** How many different ways it looks when turned: 1 is the same every way. */ ways: (hex: boolean) => number; draw: (f: Face) => Part[] };

const D = Math.PI / 180;
const at = (r: number, deg: number, [x, y]: Point = [0, 0]): Point => [x + r * Math.cos(deg * D), y + r * Math.sin(deg * D)];
const arc = (r: number, from: number, to: number, mid: Point = [0, 0]): Ring => { const n = Math.max(2, Math.ceil(Math.abs(to - from) / 6)); return Array.from({ length: n + 1 }, (_, i) => at(r, from + (to - from) * i / n, mid)); };
const disc = (r: number, mid: Point = [0, 0]): Ring => arc(r, 0, 354, mid);
const c = (n: number, ...rings: Ring[]): Part[] => rings.map(ring => ({ c: n, ring }));
const round = (n: number, f: (deg: number, i: number) => Ring, from = 0): Ring[] => Array.from({ length: n }, (_, i) => f(from + i * 360 / n, i));
/** A leaf between two points, `wide` at its middle: two arcs. */
function leaf(a: Point, b: Point, wide: number): Ring {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), n = 14, side = (s: number, i: number): Point => { const t = i / n, bow = s * wide / 2 * 4 * t * (1 - t) * (0.72 + 0.28 * Math.sin(Math.PI * t)); return [a[0] + dx * t - dy / l * bow, a[1] + dy * t + dx / l * bow]; };
  return [...Array.from({ length: n }, (_, i) => side(-1, i)), ...Array.from({ length: n }, (_, i) => side(1, n - i))];
}
/** A thin stalk from a point that swells to a round end at another. */
function seed(a: Point, b: Point, thin: number, wide: number): Ring {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Point = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], r = wide / 2, put = (t: number, s: number): Point => [a[0] + u[0] * t - u[1] * s, a[1] + u[1] * t + u[0] * s];
  const edge: Point[] = [[0, thin / 2], [l * 0.45, thin * 0.8], [l * 0.7, r * 0.72], ...[90, 60, 30, 0].map((d): Point => [l - r + r * Math.cos(d * D), r * Math.sin(d * D)])];
  return [...edge.map(([t, s]) => put(t, -s)), ...edge.slice(0, -1).reverse().map(([t, s]) => put(t, s))];
}
/** Whether any point of a ring lies on the tile. */
const reaches = (f: Face, r: Ring): boolean => r.some(([x, y]) => Math.abs(x) < f.w / 2 - 0.01 && Math.abs(y) < f.h / 2 - 0.01);
/** A star of n points between two circles. */
const star = (n: number, out: number, inn: number, from = 90): Ring => Array.from({ length: 2 * n }, (_, i) => at(i % 2 ? inn : out, from + i * 180 / n));
const bar = (a: Point, b: Point, wide: number): Ring => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Point = [-(b[1] - a[1]) / l * wide / 2, (b[0] - a[0]) / l * wide / 2]; return [[a[0] - u[0], a[1] - u[1]], [b[0] - u[0], b[1] - u[1]], [b[0] + u[0], b[1] + u[1]], [a[0] + u[0], a[1] + u[1]]]; };
/** Far enough past the tile that the cut decides. */
const far = (f: Face) => f.w + f.h;
/** The corner a motif grows from: lower left, and of a hexagon the one at 240 degrees. */
const corner = (f: Face): Point => f.hex ? at(f.w / 2, 240) : [-f.w / 2, -f.h / 2];
/** How long a side is that meets there. */
const side = (f: Face): number => f.hex ? f.w / 2 : f.h;
const corners = (f: Face): Point[] => f.hex ? [0, 60, 120, 180, 240, 300].map(d => at(f.w / 2, d)) : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * f.w / 2, y * f.h / 2]);
/** Of a long tile, the middles of the squares it is made of, so that a round motif stays round. */
const cells = (f: Face): Point[] => { const n = f.hex ? 1 : Math.max(1, Math.round(f.w / f.h)); return Array.from({ length: n }, (_, i) => [(i + 0.5) * f.w / n - f.w / 2, 0]); };
const each = (f: Face, draw: (f: Face) => Part[]): Part[] => { const n = cells(f), w = f.w / n.length; return n.flatMap(([x]) => draw({ ...f, w }).flatMap(p => intersect([poly(p.ring)], [poly(f.hex ? hexagon(f) : rect(-w / 2, -f.h / 2, w, f.h))]).map(q => ({ c: p.c, ring: q.outer.map(([a, b]): Point => [a + x, b]) })))); };
const hexagon = (f: Pick<Face, 'w'>): Ring => [0, 60, 120, 180, 240, 300].map(d => at(f.w / 2, d));
/** Straight bands across, `n` of them with as much ground between. */
const bands = (f: Face, n: number, deg: number, share = 0.5): Ring[] => { const span = Math.abs(f.w * Math.sin(deg * D)) + Math.abs(f.h * Math.cos(deg * D)), step = span / n; return Array.from({ length: n }, (_, i) => { const m = -span / 2 + (i + 0.5) * step, o = at(m, deg + 90); return bar(at(far(f), deg + 180, o), at(far(f), deg, o), step * share); }); };

export const MOTIFS = {
  half: { name: 'half and half', joins: 'diamonds, zigzags, pinwheels and large triangles', colors: 2, ways: hex => hex ? 6 : 4, draw: f => c(1, f.hex ? [at(f.w, 240), at(f.w, 300), at(f.w, 0), at(f.w, 60)] : [[-f.w / 2, -f.h / 2], [f.w / 2, -f.h / 2], [f.w / 2, f.h / 2]]) },
  quarter: { name: 'quarter circle', joins: 'full circles, waves and winding ribbons', colors: 2, ways: hex => hex ? 6 : 4, draw: f => c(1, disc(side(f) * (f.hex ? 1 : 0.995), corner(f))) },
  arcs: { name: 'nested arcs', joins: 'large ringed circles and waves', colors: 3, ways: hex => hex ? 6 : 4, draw: f => { const s = side(f), o = corner(f); return [...c(1, disc(s * 0.92, o)), ...c(0, disc(s * 0.72, o)), ...c(2, disc(s * 0.54, o)), ...c(0, disc(s * 0.34, o)), ...c(1, disc(s * 0.17, o))]; } },
  'half-moon': { name: 'half circle', joins: 'full circles, scallops and rows of hills', colors: 2, ways: hex => hex ? 6 : 4, draw: f => { const r = Math.min(f.w / 2, f.h) * 0.94, y = f.hex ? -f.r : -f.h / 2; return c(1, disc(f.hex ? f.w / 2 : r, [0, y])); } },
  crescent: { name: 'crescent', joins: 'chains of moons that face each other', colors: 2, ways: hex => hex ? 6 : 4, draw: f => each(f, f => [...c(1, disc(f.r * 0.8)), ...c(0, disc(f.r * 0.66, at(f.r * 0.3, 45)))]) },
  stripes: { name: 'stripes', joins: 'steps, basketweave and nested squares', colors: 2, ways: hex => hex ? 3 : 2, draw: f => c(1, ...bands(f, Math.max(3, Math.round(3 * f.h / Math.min(f.w, f.h))), 0)) },
  slant: { name: 'slanted stripes', joins: 'chevrons, diamonds and nested squares', colors: 2, ways: () => 2, draw: f => c(1, ...bands(f, Math.round(4 * (f.w + f.h) / (2 * f.h)) + 1, f.hex ? 30 : 45)) },
  waves: { name: 'waves', joins: 'water that runs on along the row', colors: 2, ways: hex => hex ? 6 : 4, draw: f => { const n = 4, step = f.h / n, k = Math.max(1, Math.round(f.w / f.h)), line = (y: number): Ring => Array.from({ length: 24 * k + 1 }, (_, i) => { const t = i / (24 * k); return [(t - 0.5) * f.w, y + step * 0.24 * Math.sin(2 * Math.PI * t * k)]; }); return c(1, ...Array.from({ length: n }, (_, i) => { const y = -f.h / 2 + (i + 0.5) * step; return [...line(y - step * 0.22), ...line(y + step * 0.22).reverse()]; })); } },
  rings: { name: 'rings', joins: 'a calm grid of targets', colors: 3, ways: () => 1, draw: f => each(f, f => [...c(1, disc(f.r * 0.86)), ...c(0, disc(f.r * 0.66)), ...c(2, disc(f.r * 0.48)), ...c(0, disc(f.r * 0.26))]) },
  circle: { name: 'circle', joins: 'even rounds with a small star of ground between them', colors: 3, ways: () => 1, draw: f => each(f, f => [...c(1, disc(f.r * 0.9)), ...c(2, disc(f.r * 0.36)), ...c(2, ...corners(f).map(o => disc(f.r * 0.24, o)))]) },
  dots: { name: 'dots', joins: 'an even field of dots, whichever way it lies', colors: 2, ways: () => 1, draw: f => { if (f.hex) return c(1, disc(f.r * 0.15), ...round(6, a => disc(f.r * 0.15, at(f.r * 0.62, a))), ...round(6, a => disc(f.r * 0.09, at(f.r * 0.84, a)), 30)); const n = 3, m = Math.round(n * f.w / f.h), s = f.h / n; return c(1, ...Array.from({ length: m * n }, (_, i) => disc(s * 0.27, [(i % m + 0.5) * f.w / m - f.w / 2, (Math.floor(i / m) + 0.5) * s - f.h / 2]))); } },
  star: { name: 'star', joins: 'eight-pointed stars with a small lozenge where four corners meet', colors: 3, ways: () => 1, draw: f => each(f, f => { const n = f.hex ? 6 : 8; return [...c(1, star(n, f.r * 0.94, f.r * (f.hex ? 0.5 : 0.62), f.hex ? 30 : 90)), ...c(0, star(n, f.r * 0.5, f.r * 0.33, f.hex ? 30 : 90)), ...c(2, disc(f.r * 0.16)), ...c(2, ...corners(f).map(([x, y]) => star(4, f.r * 0.3, f.r * 0.13, 0).map(([a, b]): Point => [a + x, b + y])))]; }) },
  sun: { name: 'sun', joins: 'suns with rays that reach the joints', colors: 3, ways: () => 1, draw: f => each(f, f => { const n = f.hex ? 12 : 16; return [...c(1, ...round(n, a => [at(f.r * 0.46, a - 100 / n), at(f.r * 0.46, a + 100 / n), at(f.r * (f.hex ? 1.02 : 1), a)], f.hex ? 30 : 0)), ...c(0, disc(f.r * 0.52)), ...c(2, disc(f.r * 0.4))]; }) },
  dandelion: { name: 'dandelion', joins: 'round seed heads where four corners meet, with a calm star of ground between them', colors: 2, ways: () => 1, draw: f => each(f, f => { const R = f.hex ? f.w / 2 : f.r, n = f.hex ? 30 : 32; return corners(f).flatMap(o => c(1, disc(R * 0.25, o), ...round(n, a => seed(at(R * 0.31, a, o), at(R * 0.96, a, o), R * 0.024, R * 0.105)).filter(r => reaches(f, r)))); }) },
  leaf: { name: 'leaf', joins: 'rings of leaves and a running vine', colors: 3, ways: hex => hex ? 3 : 2, draw: f => { const a = f.hex ? at(f.w / 2, 240) : corner(f), b: Point = [-a[0], -a[1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), p = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], u = Math.atan2(b[1] - a[1], b[0] - a[0]) / D; return [...c(1, leaf(a, b, Math.min(f.r * 0.86, l * 0.42))), ...c(2, bar(p(0.03), p(0.9), l * 0.012), ...[0.26, 0.42, 0.58].flatMap(t => [-1, 1].map(s => bar(p(t), at(f.r * 0.33 * (1 - Math.abs(t - 0.4)), u + s * 42, p(t)), l * 0.01))))]; } },
  petals: { name: 'four petals', joins: 'overlapping circles, the oldest tile pattern of all', colors: 2, ways: () => 1, draw: f => each(f, f => c(1, ...corners(f).map(o => leaf([0, 0], o, f.r * 0.5)))) },
  flower: { name: 'flower', joins: 'a garden of blooms with a bud at every corner', colors: 3, ways: () => 1, draw: f => each(f, f => { const n = f.hex ? 6 : 8; return [...c(1, ...round(n, a => leaf(at(f.r * 0.12, a), at(f.r * 0.92, a), f.r * (f.hex ? 0.46 : 0.36)), f.hex ? 30 : 0)), ...c(2, disc(f.r * 0.17), ...corners(f).map(o => disc(f.r * 0.2, o)))]; }) },
  diamond: { name: 'nested diamonds', joins: 'a net of diamonds', colors: 3, ways: hex => hex ? 3 : 1, draw: f => { const k = (s: number): Ring => f.hex ? [at(f.w / 2 * s, 0), [0, f.r * s], at(f.w / 2 * s, 180), [0, -f.r * s]] : [[f.w / 2 * s, 0], [0, f.h / 2 * s], [-f.w / 2 * s, 0], [0, -f.h / 2 * s]]; return [...c(1, k(1)), ...c(0, k(0.7)), ...c(2, k(0.44))]; } },
  triangles: { name: 'triangles', joins: 'peaks that climb in rows', colors: 2, ways: hex => hex ? 2 : 4, draw: f => { if (f.hex) return c(1, ...round(3, a => [[0, 0], at(f.w / 2, a), at(f.w / 2, a + 60)])); const n = 2, m = Math.max(1, Math.round(f.w / f.h)) * n, w = f.w / m, h = f.h / n; return c(1, ...Array.from({ length: m * n }, (_, i): Ring => { const x = (i % m) * w - f.w / 2, y = Math.floor(i / m) * h - f.h / 2; return [[x, y], [x + w, y], [x + w / 2, y + h]]; })); } },
  pinwheel: { name: 'pinwheel', joins: 'sails that turn against each other', colors: 3, ways: () => 1, draw: f => each(f, f => { const o = corners(f), n = o.length; return o.flatMap((p, i) => { const q = o[(i + 1) % n], m: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return [...c(1, [[0, 0], p, m]), ...c(2, [[0, 0], [p[0] / 2, p[1] / 2], [m[0] / 2, m[1] / 2]])]; }); }) },
  kaleidoscope: { name: 'kaleidoscope', joins: 'wedges that mirror from tile to tile', colors: 3, ways: () => 1, draw: f => each(f, f => { const n = f.hex ? 12 : 8; return [...c(1, ...round(n / 2, a => [[0, 0], at(far(f), a), at(far(f), a + 360 / n)])), ...c(2, ...round(n / 2, a => [at(f.r * 0.62, a), at(f.r * 0.62, a + 360 / n), at(f.r * 0.24, a + 180 / n)], 360 / n)), ...c(0, ...round(n / 2, a => [at(f.r * 0.62, a), at(f.r * 0.62, a + 360 / n), at(f.r * 0.24, a + 180 / n)]))]; }) },
  cube: { name: 'cube', joins: 'a flight of blocks in three tones', colors: 3, ways: hex => hex ? 6 : 4, draw: f => f.hex ? [...c(1, [[0, 0], at(f.w / 2, 180), at(f.w / 2, 240), at(f.w / 2, 300)]), ...c(2, [[0, 0], at(f.w / 2, 300), at(f.w / 2, 0), at(f.w / 2, 60)])] : each(f, f => { const o = corners(f), q: Point = [0, f.h * 0.06]; return [...c(1, [o[0], o[1], q]), ...c(2, [o[1], o[2], q])]; }) },
  nested: { name: 'nested outlines', joins: 'cells inside cells', colors: 3, ways: () => 1, draw: f => { const k = (s: number): Ring => { const d = f.r * (1 - s); return f.hex ? hexagon({ w: f.w * s }) : rect(-f.w / 2 + d, -f.h / 2 + d, f.w - 2 * d, f.h - 2 * d); }; return [...c(1, k(0.84)), ...c(0, k(0.68)), ...c(2, k(0.46)), ...c(0, k(0.28))]; } },
  hemp: { name: 'hemp leaf', joins: 'the net of stars known from Japanese joinery', colors: 2, ways: () => 1, draw: f => { const t = f.r * 0.035; if (!f.hex) return each(f, f => { const o = corners(f); return c(1, ...o.map(p => bar([0, 0], p, 2 * t)), ...o.flatMap((p, i) => { const q = o[(i + 1) % o.length], m: Point = [(p[0] + q[0]) * 0.29, (p[1] + q[1]) * 0.29]; return [bar(p, m, 2 * t), bar(m, q, 2 * t), bar([0, 0], m, 2 * t)]; })); }); const R = f.w / 2; return c(1, ...round(6, a => bar([0, 0], at(R, a), 2 * t)), ...round(6, a => { const m = at(R / Math.sqrt(3), a + 30); return bar(at(R, a), m, 2 * t); }), ...round(6, a => bar(at(R, a + 60), at(R / Math.sqrt(3), a + 30), 2 * t)), ...round(6, a => bar([0, 0], at(R / Math.sqrt(3), a + 30), 2 * t)), ...round(6, a => bar(at(R, a), at(R, a + 60), 2 * t))); } },
  honeycomb: { name: 'honeycomb', joins: 'cells that run on over the joints as long as all lie the same way', colors: 2, ways: hex => hex ? 1 : 2, draw: f => { if (f.hex) { const R = f.w / 6; return c(1, ...[[0, 0], ...[30, 90, 150, 210, 270, 330].map(a => at(R * Math.sqrt(3), a)), ...[0, 60, 120, 180, 240, 300].map(a => at(3 * R, a))].map(o => hexagon({ w: 2 * R * 0.84 }).map(([x, y]): Point => [x + o[0], y + o[1]]))); } const n = Math.max(1, Math.round(f.w / f.h)) * 4, w = f.w / n, h = f.h / 4, out: Ring[] = []; for (let row = 0; row <= 4; row++) for (let i = 0; i <= n; i++) { const x = (i + (row % 2 ? 0.5 : 0)) * w - f.w / 2, y = row * h - f.h / 2; out.push([30, 90, 150, 210, 270, 330].map((a): Point => [x + 0.5 * w * 0.86 * Math.cos(a * D) / Math.cos(30 * D), y + h * 2 / 3 * 0.86 * Math.sin(a * D)])); } return c(1, ...out); } },
  lattice: { name: 'lattice', joins: 'a trellis that runs on from tile to tile', colors: 3, ways: () => 1, draw: f => each(f, f => { const o = corners(f), t = f.r * 0.17; return f.hex ? [...c(1, ...[0, 1, 2].map(i => bar(o[i], o[i + 3], t))), ...c(2, disc(f.r * 0.2)), ...c(2, ...o.map(p => disc(f.r * 0.2, p)))] : [...c(1, bar(o[0], o[2], t), bar(o[1], o[3], t)), ...c(2, [[f.r * 0.24, 0], [0, f.r * 0.24], [-f.r * 0.24, 0], [0, -f.r * 0.24]]), ...c(2, ...o.map(p => ([[1, 0], [0, 1], [-1, 0], [0, -1]] as Point[]).map(([x, y]): Point => [p[0] + x * f.r * 0.24, p[1] + y * f.r * 0.24])))]; }) },
  ogee: { name: 'ogee', joins: 'pointed medallions, one inside the next', colors: 3, ways: hex => hex ? 3 : 2, draw: f => each(f, f => { const k = (s: number): Ring => { const q = Array.from({ length: 13 }, (_, i): Point => { const t = i / 12; return [f.r * s * (0.5 + 0.5 * Math.cos(Math.PI * t)), f.r * s * t]; }); return [...q, ...q.slice(0, -1).reverse().map(([x, y]): Point => [-x, y]), ...q.slice(1).map(([x, y]): Point => [-x, -y]), ...q.slice(1, -1).reverse().map(([x, y]): Point => [x, -y])]; }; return [...c(1, k(1)), ...c(0, k(0.74)), ...c(2, k(0.46))]; }) },
  cross: { name: 'cross', joins: 'crosses with a quarter diamond in each corner', colors: 3, ways: () => 1, draw: f => each(f, f => [...c(1, ...round(f.hex ? 6 : 4, a => { const w = f.r * 0.3; return [at(0.001, a), at(f.r * 0.78, a - 22), at(f.r * 0.9, a), at(f.r * 0.78, a + 22)].map(([x, y]): Point => [x, y]).concat([at(w * 0.2, a + 90)]); }, f.hex ? 30 : 0)), ...c(2, ...corners(f).map(o => star(4, f.r * 0.42, f.r * 0.24, 0).map(([x, y]): Point => [x + o[0], y + o[1]]))), ...c(0, disc(f.r * 0.12))]) },
  plaid: { name: 'plaid', joins: 'woven bands that run on over the joints as long as all lie the same way', colors: 3, ways: hex => hex ? 6 : 4, draw: f => each(f, f => { const w = f.r * 0.62, t = f.r * 0.12; return [...c(1, bar([-far(f), 0], [far(f), 0], w), bar([0, -far(f)], [0, far(f)], w)), ...c(2, rect(-w / 2, -w / 2, w, w)), ...c(0, bar([-far(f), f.r * 0.62], [far(f), f.r * 0.62], 0.001)), ...c(2, bar([-far(f), f.r * 0.7], [far(f), f.r * 0.7], t), bar([f.r * 0.7, -far(f)], [f.r * 0.7, far(f)], t))]; }) },
} satisfies Record<string, Kind>;
export type MotifKind = keyof typeof MOTIFS;
export const isMotif = (k: string): k is MotifKind => Object.hasOwn(MOTIFS, k);
const kinds: Record<string, Kind> = MOTIFS;

/** The areas of one color on a face, none over another. The ground, color 0, is what is left. */
export type Cell = { c: number; shape: Poly };
const drawn = new Map<string, { cells: Cell[]; shares: number[] }>();
const MOST = 200;
/** The areas of a motif on a tile of this size, in the tile's own frame. */
export function cellsOf(kind: string, shape: 'rectangle' | 'hexagon', w: number, h: number): { cells: Cell[]; /** Of the face, for each color. */ shares: number[] } {
  const key = `${kind}/${shape}/${w.toFixed(1)}/${h.toFixed(1)}`, had = drawn.get(key); if (had) return had;
  const k = kinds[kind], hex = shape === 'hexagon', f: Face = { w, h, r: Math.min(w, h) / 2, hex }, face = [poly(hex ? hexagon(f) : rect(-w / 2, -h / 2, w, h))], all = area(face), made: Cell[] = [], over: Poly[] = [];
  // From the top down, so that each part keeps only what nothing covers.
  for (const p of k ? k.draw(f).toReversed() : []) { if (!(area([poly(p.ring)]) > 0.01)) continue; let own = intersect([poly(p.ring)], face); for (const o of over) if (own.length && touches(own, o)) own = subtract(own, [o]); over.push(...own); if (p.c) made.push(...own.filter(q => area([q]) > 0.05).map(shape => ({ c: p.c, shape }))); }
  const shares = [0, 1, 2].map(n => made.reduce((t, x) => x.c === n ? t + area([x.shape]) : t, 0) / all); shares[0] = Math.max(0, 1 - shares[1] - shares[2]);
  const out = { cells: made, shares }; drawn.set(key, out); if (drawn.size > MOST) drawn.delete(drawn.keys().next().value!); return out;
}
const touches = (a: Poly[], b: Poly): boolean => { const p = bounds(a.map(x => x.outer)), q = bounds([b.outer]); return p.x0 < q.x1 && p.x1 > q.x0 && p.y0 < q.y1 && p.y1 > q.y0; };

/** Patterns begin the outline of a hexagon at its lower right corner, 30 degrees under the level: from there to its frame. Taken from the first corner and not from the nearest of six, so that a tile in a layer
 *  that is itself turned still faces its neighbors as it did before. */
export const HEX_FROM = 60;
/** Where the frame of a tile lies: its middle, and how far it is turned (degrees). A long tile has its frame along its long side, whichever way it is laid. */
function frame(whole: Ring, hex: boolean): { mid: Point; deg: number; w: number; h: number } {
  const n = whole.length, mid: Point = [whole.reduce((t, p) => t + p[0], 0) / n, whole.reduce((t, p) => t + p[1], 0) / n];
  if (hex) { const deg = Math.atan2(whole[0][1] - mid[1], whole[0][0] - mid[0]) / D, w = 2 * Math.hypot(whole[0][0] - mid[0], whole[0][1] - mid[1]), at = (deg + HEX_FROM + 360) % 360; return { mid, deg: at > 359.99 ? 0 : at, w, h: w * Math.sqrt(3) / 2 }; }
  const run = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]), a = run(whole[0], whole[1]), b = run(whole[1], whole[2]), long = b > a + 0.5, [p, q] = long ? [whole[1], whole[2]] : [whole[0], whole[1]]; let deg = Math.atan2(q[1] - p[1], q[0] - p[0]) / D;
  if (long || a > b + 0.5) deg = deg > 90.01 ? deg - 180 : deg <= -89.99 ? deg + 180 : deg;
  return { mid, deg, w: Math.max(a, b), h: Math.min(a, b) };
}
/** Only on faces we can place it on: four-sided tile and hexagons. */
export const bearsMotif = (m: Pick<Material, 'shape'>): boolean => m.shape === 'rectangle' || m.shape === 'hexagon';
/** The colored areas on one piece as it lies and is cut. Color 0 is the piece itself. Null for tile without a motif. */
export function motifOn(m: Pick<Material, 'shape' | 'motif'>, p: { whole: Ring; shape: Poly; cut?: boolean; turn?: number }): { color: string; shape: Poly }[] | null {
  if (!m.motif || !bearsMotif(m) || !isMotif(m.motif.kind) || p.whole.length !== (m.shape === 'hexagon' ? 6 : 4)) return null;
  const { mid, deg, w, h } = frame(p.whole, m.shape === 'hexagon'), all = deg + (p.turn ?? 0), put = (r: Ring): Ring => r.map(q => { const [x, y] = rotate(q, all); return [x + mid[0], y + mid[1]]; }), colors = m.motif.colors;
  return cellsOf(m.motif.kind, m.shape === 'hexagon' ? 'hexagon' : 'rectangle', w, h).cells.flatMap(({ c, shape }) => { const laid = { outer: put(shape.outer), holes: shape.holes.map(put) }, color = colorAt(colors, c); return (p.cut ?? true ? intersect([laid], [p.shape]) : [laid]).map(shape => ({ color, shape })); });
}
/** Of the six ways a hexagon may be begun from, the first from the level up. */
const least = (deg: number): number => { const a = deg % 60; return a > 59.99 ? 0 : a; };
/** The outline of a hexagon on a page, begun from the corner that makes its pattern lie as `toUpright` brings it. */
export function begun(card: Ring): Ring { const n = Math.round((frame(card, true).deg - least(frame(card, true).deg)) / 60); return card.map((_, i) => card[(i + 6 - n) % 6]); }
/** How far (degrees) a tile that was turned to lie on a page, `card`, still has to be turned so that its pattern lies there as the tile lies unturned. Null for tile without a motif. */
export function toUpright(m: Pick<Material, 'shape' | 'motif'>, p: { whole: Ring; shape: Poly; turn?: number }, card: Ring): number | null {
  if (!motifOn(m, { ...p, cut: false })) return null;
  const way = (r: Ring) => Math.atan2(r[1][1] - r[0][1], r[1][0] - r[0][0]) / D, hex = m.shape === 'hexagon', lies = frame(p.whole, hex).deg + (p.turn ?? 0) + way(card) - way(p.whole), by = (((hex ? least(frame(card, true).deg) : 0) - lies) % 360 + 360) % 360;
  return Math.round(by * 1000) / 1000 % 360;
}
const same = new Map<string, number[]>();
/** The turns (degrees, 0 first) after which the pattern of a tile looks as before: a piece cut from it can be used turned by these. */
export function turnsAlike(m: Pick<Material, 'shape' | 'motif' | 'size'>, turns: number[]): number[] {
  const hex = m.shape === 'hexagon', w = hex ? m.size[0] / Math.cos(30 * D) : Math.max(...m.size), h = hex ? m.size[0] : Math.min(...m.size), key = [m.motif!.kind, m.motif!.colors.join(), m.shape, w, h, turns].join('|'), had = same.get(key); if (had) return had;
  const { cells } = cellsOf(m.motif!.kind as MotifKind, hex ? 'hexagon' : 'rectangle', w, h), within = (r: Ring, [x, y]: Point) => r.reduce((n, [ax, ay], i) => { const [bx, by] = r[(i + 1) % r.length]; return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !n : n; }, false);
  const seen = (p: Point) => { const c = cells.find(c => within(c.shape.outer, p) && !c.shape.holes.some(r => within(r, p))); return colorAt(m.motif!.colors, c ? c.c : 0); }, spots: Point[] = [];
  for (let i = 0; i < 23; i++) for (let k = 0; k < 23; k++) { const p: Point = [((i + 0.43) / 23 - 0.5) * w, ((k + 0.57) / 23 - 0.5) * h]; if (!hex || Math.hypot(...p) < h / 2) spots.push(p); }
  const own = spots.map(seen), out = turns.filter(t => !t || spots.filter((p, i) => seen(rotate(p, t)) !== own[i]).length < spots.length * 0.03); same.set(key, out); return out;
}
/** All that is painted on these pieces, color by color, the ground first: for flat pictures, which lay it over the pieces. Null for tile without a motif. */
export function motifFills(m: Pick<Material, 'shape' | 'motif'>, pieces: { whole: Ring; shape: Poly; cut?: boolean; turn?: number }[]): [color: string, shapes: Poly[]][] | null {
  if (!m.motif || !pieces.length || !motifOn(m, pieces[0])) return null;
  const by = new Map<string, Poly[]>([[m.motif.colors[0], pieces.map(p => p.shape)]]); for (const p of pieces) for (const { color, shape } of motifOn(m, p) ?? []) { let own = by.get(color); if (!own) by.set(color, own = []); own.push(shape); }
  return [...by];
}
/** With two colors the third is the second again. */
export const colorAt = (colors: string[], n: number): string => colors[Math.min(n, colors.length - 1)];

const channels = (hex: string) => [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const back = (v: number[]) => `#${v.map(x => Math.min(1, Math.max(0, x))).map(x => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('')}`;
/** What the colors of a motif look like from far away: their light, mixed by how much of the face each takes. */
export function averageOf(motif: { kind: string; colors: string[] }, m: Pick<Material, 'shape' | 'size'>): string {
  const [w, h, hex] = faceSize(m), { shares } = cellsOf(motif.kind, hex ? 'hexagon' : 'rectangle', w, h);
  return back([0, 1, 2].map(i => shares.reduce((t, s, n) => t + s * channels(colorAt(motif.colors, n))[i], 0)));
}
/** Between two colors, in light. */
export const midway = (a: string, b: string, part = 0.5): string => { const [p, q] = [channels(a), channels(b)]; return back(p.map((v, i) => v + (q[i] - v) * part)); };
/** L* of a color. Worked out here, because wear.ts, which has the whole of CIE Lab, needs the job and the job needs this file. */
export const lightOf = (hex: string): number => { const [r, g, b] = channels(hex), y = 0.2126 * r + 0.7152 * g + 0.0722 * b; return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : y * 24389 / 27; };

/** White, where a maker names one color of two and its page does not say the other; and a warm gray beside a pale one. */
const OTHER = '#f1ede4', OTHER_DARK = '#a79f92';
/** The colors of a motif, ground first, from what is known: the colors its name says, else the one average color of its picture and how far apart its light and dark lie. `gave` says which. */
export function motifColors(kind: MotifKind, m: Pick<Material, 'shape' | 'size'>, said: string[], photo: { color: string; spread: number } | null, pressed = false, /** The white that the same series sells plain. */ white?: string): { colors: string[]; gave: string } {
  const three = kinds[kind].colors === 3, all = (a: string, b: string, more?: string) => [a, b, ...three ? [more ?? midway(a, b, 0.42)] : []];
  if (pressed) { const own = said[0] ?? photo?.color ?? OTHER, by = lightOf(own) > 40 ? -8 : 8; return { colors: all(own, toned(own, by)), gave: 'one color in two tones, because its pattern is in the surface and not in color' }; }
  if (said.length > 1 && photo && lightOf(photo.color) > Math.max(...said.slice(0, 2).map(lightOf)) + 15) return { colors: all(photo.color, said[1], said[0]), gave: 'the colors its name says, on a pale ground after its average color' };
  if (said.length > 1) { const [a, b, x] = said.slice(0, 3), up = lightOf(a) >= lightOf(b); return { colors: all(up ? a : b, up ? b : a, x), gave: 'its colors, as the name says them' }; }
  if (said.length) {
    // The average is the light of both together, so with one of them and its share the other can be worked out.
    const own = said[0], part = 1 - cellsShare(kind, m), light = photo && Math.abs(lightOf(photo.color) - lightOf(own)) > 8 ? back(channels(photo.color).map((v, i) => Math.min(0.9, Math.max(0.015, (v - part * channels(own)[i]) / (1 - part))))) : null;
    if (light) return { colors: lightOf(light) >= lightOf(own) ? all(light, own) : all(own, light), gave: 'the color its name says; the other worked out from the average' };
    const pale = lightOf(own) <= 78; return { colors: pale ? all(white ?? OTHER, own) : all(own, OTHER_DARK), gave: `the color its name says; the other is not on its page, so ${!pale ? 'a warm gray' : white ? 'the white of its series' : 'white'} is assumed` };
  }
  if (photo) { const gap = Math.max(9, Math.min(74, photo.spread * 1.05)), part = cellsShare(kind, m); return { colors: all(toned(photo.color, gap * (1 - part)), toned(photo.color, -gap * part)), gave: 'light and dark of its one average color' }; }
  return { colors: all(OTHER, '#5d6a70'), gave: 'no color known: white and gray stand in until you set them' };
}
/** How much of the face is ground. */
const cellsShare = (kind: string, m: Pick<Material, 'shape' | 'size'>): number => { const [w, h, hex] = faceSize(m); return Math.min(0.85, Math.max(0.15, cellsOf(kind, hex ? 'hexagon' : 'rectangle', w, h).shares[0])); };
const faceSize = (m: Pick<Material, 'shape' | 'size'>): [number, number, boolean] => m.shape === 'hexagon' ? [m.size[0] / Math.cos(30 * D), m.size[0], true] : [Math.max(...m.size), Math.min(...m.size), false];
/** The same color, lighter or darker by so much L*. */
function toned(hex: string, by: number): string { const l = lightOf(hex), want = Math.min(95, Math.max(12, l + by)), y = (v: number) => v > 8 ? ((v + 16) / 116) ** 3 : v / 903.3, k = y(want) / Math.max(1e-4, y(l)), at = channels(hex).map(v => v * k), top = Math.max(...at); return back(top > 0.92 ? at.map(v => v + (0.92 - v) * Math.min(1, (top - 0.92) / top * 1.6)) : at); }

/** The word for a pattern in a maker's name, and the kind it names. Only words that say what is seen; the drawing is ours. */
const WORDS: [RegExp, MotifKind][] = [
  [/\bhalf moon\b|\bhalf circles?\b|\bscallop\b/, 'half-moon'], [/\bcrescent\b/, 'crescent'], [/\bquarter (?:circle|round)\b/, 'quarter'], [/\bhalf and half\b|\bdiagonal\b/, 'half'], [/\barcs?\b|\brainbow\b/, 'arcs'],
  [/\bsun\b|\bsole\b/, 'sun'], [/\bstarlit\b|\bstella\b|\bstar\b/, 'star'], [/\btarget\b|\brings?\b/, 'rings'], [/\bframe\b/, 'nested'], [/\bconvex\b/, 'dots'], [/\bcircolo\b|\bcircles?\b/, 'circle'], [/\bdots?\b/, 'dots'], [/\bbirdseye\b/, 'dots'], [/\bpetalo\b|\bpetals?\b|\bclover\b/, 'petals'],
  [/\bfiore\b|\bblossom\b|\bflower\b|\blily\b|\bfloral\b/, 'flower'], [/\bdandelion\b/, 'dandelion'], [/\bleaf\b|\bbotanical\b/, 'leaf'], [/\bcube\b/, 'cube'], [/\basanoha\b/, 'hemp'], [/\bhoneycomb\b/, 'honeycomb'], [/\bpinwheel\b/, 'pinwheel'], [/\bkaleido(?:scope)?\b/, 'kaleidoscope'],
  [/\btriangles?\b|\bpeak\b|\bquilt\b/, 'triangles'], [/\bplaid\b|\bweave\b/, 'plaid'], [/\blattice\b|\btrellis\b/, 'lattice'], [/\brombo\b|\bdiamond\b|\bargyle\b/, 'diamond'], [/\bcroix\b|\bcross\b|\bfleur-de-lis\b/, 'cross'], [/\barabesque\b/, 'ogee'],
  [/\bripple\b|\bwaves?\b/, 'waves'], [/\bstripes?\b/, 'stripes'], [/\bprism\b/, 'slant'],
];
/** For patterned tile whose name is only a name: patterns of ours that cement tile is known for, one for each name and always the same. */
const LOOSE: MotifKind[] = ['star', 'petals', 'flower', 'lattice', 'cross', 'kaleidoscope', 'ogee', 'diamond'];
export const kindNamed = (text: string): { kind: MotifKind; words: string } | null => { for (const [r, kind] of WORDS) { const m = r.exec(text.toLowerCase()); if (m) return { kind, words: m[0] }; } return null; };
export const kindFor = (name: string): MotifKind => { let h = 7; for (const ch of name.toLowerCase()) h = h * 31 + ch.charCodeAt(0) >>> 0; return LOOSE[h % LOOSE.length]; };
/** Which named arrangement (WAYS of compose.ts) to try first with which pattern, and what it then makes: judged by eye from tools/turn-sheet.ts, best first. What is not here came out as fragments:
 *  “circles” of half moons on squares, for one, makes no circle. Tile that is missing looks best as the pattern lays it. */
type Form = 'square' | 'hexagon' | 'long';
export const SUITS: Record<Form, Partial<Record<MotifKind, [way: string, makes: string][]>>> = {
  square: {
    half: [['diamonds', 'a net of diamonds'], ['scales', 'rows of peaks'], ['zigzag', 'level zigzag bands'], ['diagonal', 'bold slanted bands'], ['pinwheel', 'small sails']],
    quarter: [['scales', 'rows of hills'], ['circles', 'full circles'], ['waves', 'scalloped bands'], ['diagonal', 'winding ribbons'], ['bubbles', 'circles that climb']],
    arcs: [['waves', 'ribbons that swing across the wall'], ['scales', 'ringed hills like Japanese waves'], ['diagonal', 'ribbons on the slant']],
    'half-moon': [['alternate', 'full circles like a checkerboard'], ['rows', 'full circles in rows with bare rows between'], ['columns', 'half moons up and down']],
    crescent: [['rows', 'moons up in one row and down in the next'], ['random', 'moons in every phase']],
    stripes: [['weave', 'a basketweave'], ['random', 'a loose patchwork']],
    slant: [['diamonds', 'nested diamonds'], ['zigzag', 'fine chevrons']],
    leaf: [['weave', 'rings of leaves'], ['zigzag', 'garlands'], ['one-way', 'leaves in the wind']],
    triangles: [['rows', 'rows of small diamonds'], ['columns', 'peaks up and down']],
    cube: [['pinwheel', 'eight-pointed stars'], ['diagonal', 'folded bands on the slant']],
  },
  hexagon: {
    half: [['circles', 'large triangles'], ['flowers', 'large hexagon rings'], ['rows', 'upright stripes']],
    quarter: [['rows', 'twisted ribbons'], ['circles', 'full circles in wide ground'], ['alternate', 'short waves']],
    arcs: [['rows', 'ringed ribbons'], ['circles', 'ringed circles in wide ground']],
    'half-moon': [['alternate', 'pods on the slant'], ['rows', 'a rope across']],
    crescent: [['rows', 'moons up in one row and down in the next'], ['random', 'moons in every phase']],
    stripes: [['circles', 'a woven net of threes'], ['flowers', 'a basketweave in six directions']],
    slant: [['circles', 'nested triangles and stars']],
    leaf: [['circles', 'leaves that meet as flowers'], ['flowers', 'large rings of leaves'], ['one-way', 'chains of upright leaves']],
    cube: [['circles', 'large cubes in three colors'], ['rows', 'folded ribbons over stripes']],
  },
  long: {
    half: [['alternate', 'long slanted bands'], ['columns', 'sails, tip to tip'], ['rows', 'slanted checks']],
    quarter: [['alternate', 'winding ribbons'], ['rows', 'quarter moons like a checkerboard']],
    arcs: [['alternate', 'small rainbows on the slant']],
    'half-moon': [['rows', 'full circles in straight rows'], ['alternate', 'full circles, every other column half way up'], ['columns', 'half moons up and down']],
    crescent: [['rows', 'moons up in one row and down in the next']],
    triangles: [['rows', 'rows of small diamonds']],
    cube: [['alternate', 'folded bands on the slant'], ['rows', 'folded bands across']],
  },
};
export const formOf = (m: Pick<Material, 'shape' | 'size'>): Form => m.shape === 'hexagon' ? 'hexagon' : turnsOf(m).length === 4 ? 'square' : 'long';
export const suitsOf = (m: Pick<Material, 'shape' | 'size' | 'motif'>): [way: string, makes: string][] => (m.motif && isMotif(m.motif.kind) && SUITS[formOf(m)][m.motif.kind]) || [];
/** How it can be turned, for a list or an answer. */
export function motifWords(m: Pick<Material, 'shape' | 'size' | 'motif'>): string {
  if (!m.motif || !isMotif(m.motif.kind)) return ''; const all = turnsOf(m), ways = all.length / turnsAlike(m, all).length, k = kinds[m.motif.kind], suits = suitsOf(m);
  return `${k.name} in ${m.motif.colors.join(', ')}; ${ways === 1 ? 'looks the same however it is turned' : `${ways} ways to lie. ${suits.length ? `${m.shape === 'hexagon' ? 'With' : 'Laid in straight rows, with'} “turn” of compose: ${suits.map(([w, says]) => `${w} (${says})`).join(', ')}` : 'Best as the pattern lays it'}`}`;
}

/** Whether one sees on the face of a tile which way it lies. Where some tile of a wall shows it, the plain tile beside it is neither turned nor given an arrow. */
export const hasFace = (m: Pick<Material, 'motif' | 'veins'>): boolean => !!m.motif || m.veins.amount > 0;

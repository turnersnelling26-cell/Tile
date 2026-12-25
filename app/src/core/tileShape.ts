// The shapes tile comes in, besides the rectangle. Each is given round its middle, with its cell: the tile and its share of the joints. Laid in rows
// one `step` apart, every second row moved by half a step, the cells of a hexagon, picket, diamond, fish scale or lantern fill the plane. Triangles take
// turns pointing up and down, and stars leave room for crosses between them: see patterns.ts.
import type { Material, Pattern } from './job.ts';
import { pebbleAt } from './pebble.ts';
import { bounds, offset, poly, ringArea, type Point, type Ring } from './geometry.ts';

export type Shape = Exclude<Material['shape'], 'none'>;
/** The shape a pattern is laid with. `role` is 0 for its main tile, 1 for the first of the others. */
export const shapeFor = (type: Pattern['type'], role = 0): Shape => type === 'hexagon' || type === 'picket' || type === 'diamond' || type === 'fish-scale' || type === 'lantern' || type === 'triangle' || type === 'round' || type === 'pebble' ? type : type === 'cubes' ? 'diamond' : type === 'star-cross' ? role ? 'cross' : 'star' : 'rectangle';
/** What to call a tile of each shape, after its size. */
export const SHAPE_WORDS: Record<Shape, string> = { rectangle: 'rectangle', hexagon: 'hexagon', picket: 'picket', diamond: 'diamond', 'fish-scale': 'fish scale', lantern: 'lantern', triangle: 'triangle', star: 'star', cross: 'cross', round: 'round', pebble: 'pebble' };
/** Shapes with one size, across. For pebbles it is about that, no two being alike. */
export const oneSize = (shape: Material['shape']): boolean => shape === 'hexagon' || shape === 'fish-scale' || shape === 'star' || shape === 'cross' || shape === 'round' || shape === 'pebble';
/** The size of a tile with its shape, in the way of writing that `len` has. */
export const faceWords = (m: Material, len: (mm: number) => string): string =>
  `${oneSize(m.shape) ? len(m.size[0]) : `${len(m.size[0])} × ${len(m.size[1])}`}${m.shape === 'rectangle' || m.shape === 'none' ? '' : ` ${SHAPE_WORDS[m.shape]}`}`;

/** An upright hexagon `a` to each side of the middle, with straight sides from -s to s and points at -t and t. Its first side runs up. */
const pointed = (a: number, s: number, t: number): Ring => [[a, -s], [a, s], [0, t], [-a, s], [-a, -s], [0, -t]];
/** Lines a quarter of a circle is drawn with. */
const ARC = 12;
/** A half round on top, hollowed below by the rounds of the next row. It starts at the top. */
function scale(across: number): Ring {
  const r = across / 2, at = (cx: number, cy: number, from: number, way: number): Ring => Array.from({ length: ARC }, (_, i) => { const a = (from + way * i / ARC * 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  return [...at(0, 0, 90, 1), ...at(-r, -r, 90, -1), ...at(r, -r, 180, -1), ...at(0, 0, 0, 1)];
}
/** A scale's outline a joint inside its cell, made the same on both sides, so that its point is halfway round from its top. */
function inside(cell: Ring, joint: number): Ring {
  if (!joint) return cell;
  const all = offset([poly(cell)], -joint / 2)[0].outer, b = bounds([all]), isLeft = (p: Point) => p[0] < -1e-3;
  const from = all.findIndex((p, i) => isLeft(p) && !isLeft(all[(i + all.length - 1) % all.length])), left = [...all.slice(from), ...all.slice(0, from)].filter(isLeft); // from the top down
  return [[0, b.y1], ...left, [0, b.y0], ...left.map(([x, y]): Point => [-x, y]).reverse()];
}

/** How far the sides of a lantern swing: 0 would leave a diamond, 1 make its sides round and its points as thin as a needle. Our own choice. */
const SWING = 0.6;
/** Lines each of the eight curves of a lantern is drawn with. */
const BEND = 6;
/** A lantern whose cell is `w` by `h`, a distance `d` inside it. From its point on top each side swings in and then out, in two equal arcs, so that the
 *  hollow of one tile takes the shoulder of the next. It starts at the top. */
function lantern(w: number, h: number, d: number): Ring | null {
  const a = w / 2, b = h / 2, along = Math.atan2(b, a), turn = SWING * (Math.PI / 2 - along), r = Math.hypot(a, b) / 4 / Math.sin(turn), slope = along + turn;
  // The upper right side. The middle of its first arc lies outside the tile, that of the second inside: moving in makes one wider and the other tighter.
  const nx = r * Math.sin(slope), ny = r * Math.cos(slope), one: Point = [nx, b + ny], two: Point = [a - nx, -ny], R = r + d, q = r - d;
  if (q <= 0 || R <= nx || q <= ny) return null;
  const top = Math.atan2(-Math.sqrt(R * R - nx * nx), -nx), side = Math.atan2(ny, Math.sqrt(q * q - ny * ny)), mid = Math.atan2(-b / 2 - ny, a / 2 - nx); // directions from the middles of the arcs
  // Corners lie in the directions they have on the cell, so that the short lines of two neighbors run side by side. Those past the points of this one go.
  const step = 2 * turn / BEND, arc = ([x, y]: Point, rad: number, from: number, way: number, keep: (t: number) => boolean): Ring => Array.from({ length: BEND }, (_, i) => from + way * i * step).filter(keep).map(t => [x + rad * Math.cos(t), y + rad * Math.sin(t)]);
  const start: Point = [0, one[1] + R * Math.sin(top)], end: Point = [two[0] + q * Math.cos(side), 0];
  if (start[1] <= 0 || end[0] <= 0) return null;
  const quarter = [start, ...arc(one, R, mid - 2 * turn, 1, t => t > top + step / 5), ...arc(two, q, mid + Math.PI, -1, t => t > side + step / 5)]; // from the top, up to the point on the right
  const left = quarter.map(([x, y]): Point => [x && -x, y]), low = quarter.slice(1).reverse(); // round the other way: top, left, bottom, right
  return [...left, [-end[0], 0], ...low.map(([x, y]): Point => [-x, -y]), [0, -start[1]], ...quarter.slice(1).map(([x, y]): Point => [x, -y]), end, ...low];
}
/** A circle, as an outline of so many sides, which keeps its area within 1.2%. It starts at the top. */
const SIDES = 24;
const circle = (across: number): Ring => Array.from({ length: SIDES }, (_, i) => { const a = Math.PI / 2 + 2 * Math.PI * i / SIDES; return [across / 2 * Math.cos(a), across / 2 * Math.sin(a)]; });
/** A star of eight points: two squares, one turned by 45 degrees. `across` is from point to point. It starts at the top. */
const star = (across: number): Ring => Array.from({ length: 16 }, (_, i) => { const r = across / 2 * (i % 2 ? Math.cos(Math.PI / 4) / Math.cos(Math.PI / 8) : 1), a = (90 + i * 22.5) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; });
/** What four stars leave open between them, with this joint all round. Their middles are `apart`. It starts at the top. */
const crossOf = (apart: number, joint: number): Ring => { const wide = star(apart + Math.SQRT2 * joint), half = apart / 2, tip = half - joint * Math.SQRT1_2, sides: [number, number, number, Point][] = [[-1, 1, 12, [0, tip]], [-1, -1, 16, [-tip, 0]], [1, -1, 4, [0, -tip]], [1, 1, 8, [tip, 0]]];
  return sides.flatMap(([sx, sy, from, point]) => [point, ...[1, 2, 3].map((k): Point => { const [x, y] = wide[from - k]; return [x + sx * half, y + sy * half]; })]); };
/** A triangle on its base, with two equal sides, and its cell. The base starts at (0, 0) and runs right. */
export function triangle([w, h]: [number, number], joint: number): Laid {
  // The sides move out by half a joint, which makes a larger triangle of the same shape round the middle of the circle inside it.
  const round = w * h / (w + 2 * Math.hypot(w / 2, h)), d = joint / 2, k = 1 + d / round, three = (x: number, y: number, a: number, b: number): Ring => [[x, y], [x + a, y], [x + a / 2, y + b]];
  return { ring: three(0, 0, w, h), cell: three(w / 2 * (1 - k), -d, w * k, h * k), step: [w * k, h * k] };
}
export type Laid = { ring: Ring; cell: Ring; /** From one tile to the next in its row, and from row to row. */ step: [number, number] };
/** A tile of a shape and its cell. `point` is how tall each pointed end of a picket is. */
export function laid(shape: Exclude<Shape, 'rectangle'>, [w, h]: [number, number], point: number, joint: number): Laid {
  const W = w + joint, d = joint / 2;
  if (shape === 'triangle') return triangle([w, h], joint);
  if (shape === 'star' || shape === 'cross') { const apart = w + Math.SQRT2 * joint; return { ...shape === 'star' ? { ring: star(w), cell: star(apart) } : { ring: crossOf(apart, joint), cell: crossOf(apart, 0) }, step: [apart, apart] }; }
  if (shape === 'lantern') {
    // The cell that leaves this tile its size, found by correcting it for what is missing.
    let a = w + 2 * joint, b = h + 2 * joint, ring = lantern(a, b, d);
    const wide = (r: Ring) => r[r.length * 3 / 4][0] * 2; // a quarter back from the top is the point on the right
    for (let i = 0; i < 40 && ring && (Math.abs(wide(ring) - w) > 1e-9 || Math.abs(ring[0][1] * 2 - h) > 1e-9); i++) { a += w - wide(ring); b += h - ring[0][1] * 2; ring = lantern(a, b, d); }
    if (!ring) throw new Error('This tile is too small for a joint this wide.');
    return { ring, cell: lantern(a, b, 0)!, step: [a, b / 2] };
  }
  if (shape === 'round') return { ring: circle(w), cell: pointed(W / 2, W / Math.sqrt(3) / 2, W / Math.sqrt(3)), step: [W, W * Math.sqrt(3) / 2] };
  if (shape === 'pebble') return { ...pebbleAt(0, 0, w, joint), step: [W, W * Math.sqrt(3) / 2] };
  if (shape === 'fish-scale') { const cell = scale(W); return { cell, ring: inside(cell, joint), step: [W, W / 2] }; }
  if (shape === 'diamond') {
    // Its sides move out by half a joint, which makes a larger diamond of the same shape.
    const k = 1 + d * Math.hypot(w, h) / 2 / (w * h / 4), four = (a: number, b: number): Ring => [[0, -b], [a, 0], [0, b], [-a, 0]];
    return { ring: four(w / 2, h / 2), cell: four(w * k / 2, h * k / 2), step: [w * k, h * k / 2] };
  }
  const tip = shape === 'hexagon' ? w / Math.sqrt(3) / 2 : point, tall = shape === 'hexagon' ? 4 * tip : h, slope = tip / (w / 2), top = tall / 2 + d * Math.hypot(1, slope), T = slope * W / 2;
  return { ring: pointed(w / 2, tall / 2 - tip, tall / 2), cell: pointed(W / 2, top - T, top), step: [W, 2 * top - T] };
}
/** The outline of a tile's face. The curves of a fish scale or lantern, and the arms of a cross, are drawn as they are with no joint. */
export const faceRing = (m: Material): Ring => { const [w, h] = m.size; return m.shape === 'rectangle' || m.shape === 'none' ? [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] : laid(m.shape, m.size, m.point, 0).ring; };

/** Area of one tile's face (mm²), or with a joint, of the tile and its share of the joints around it. */
export const faceArea = (m: Material, joint = 0): number =>
  m.shape === 'rectangle' || m.shape === 'none' ? (m.size[0] + joint) * (m.size[1] + joint) : m.shape === 'hexagon' || joint && (m.shape === 'round' || m.shape === 'pebble') ? (m.size[0] + joint) * (m.size[0] + joint) * Math.sqrt(3) / 2 : ringArea(laid(m.shape, m.size, m.point, joint).cell);

/** Whether an outline is a diamond stood on its point, or lying: four equal sides, and no square corner. */
export function isDiamond(r: Ring): boolean {
  if (r.length !== 4) return false;
  const [a, b] = [0, 1].map(i => [r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]]), one = Math.hypot(a[0], a[1]), two = Math.hypot(b[0], b[1]);
  return Math.abs(one - two) < 0.01 && Math.abs(a[0] * b[0] + a[1] * b[1]) > 0.001 * one * two;
}
/** Tile that is placed by its middle, because it has no side to lay along a line from a corner. */
export const byMiddle = (r: Ring): boolean => r.length > 4 || isDiamond(r); // a triangle has its base

/** Three diamonds make a cube only when they are twice as wide at one corner as at the other: 60 and 120 degrees. This is how much their length may
 *  differ from that. Our own choice. */
const CUBE_OFF = 0.03;
export const makesCube = ([w, h]: [number, number]): boolean => { const long = Math.max(w, h), short = Math.min(w, h); return Math.abs(long - short * Math.sqrt(3)) <= CUBE_OFF * long; };
/** The short way across of the diamonds of a cube, true to shape and never smaller than the tile. */
export const cubeSide = ([w, h]: [number, number]): number => Math.max(Math.min(w, h), Math.max(w, h) / Math.sqrt(3));

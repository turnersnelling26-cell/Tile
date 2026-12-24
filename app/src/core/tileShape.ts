// The shapes tile comes in, besides the rectangle: hexagon, picket, diamond and fish scale. Each is given round its middle, with its cell: the tile
// and its share of the joints. Laid in rows one `step` apart, every second row moved by half a step, the cells fill the plane.
import type { Material, Pattern } from './job.ts';
import { bounds, offset, poly, ringArea, type Point, type Ring } from './geometry.ts';

export type Shape = Exclude<Material['shape'], 'none'>;
/** The shape a pattern is laid with. */
export const shapeFor = (type: Pattern['type']): Shape => type === 'hexagon' || type === 'picket' || type === 'diamond' || type === 'fish-scale' ? type : type === 'cubes' ? 'diamond' : 'rectangle';
/** What to call a tile of each shape, after its size. */
export const SHAPE_WORDS: Record<Shape, string> = { rectangle: 'rectangle', hexagon: 'hexagon', picket: 'picket', diamond: 'diamond', 'fish-scale': 'fish scale' };
/** Shapes with one size, across. */
export const oneSize = (shape: Material['shape']): boolean => shape === 'hexagon' || shape === 'fish-scale';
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

export type Laid = { ring: Ring; cell: Ring; /** From one tile to the next in its row, and from row to row. */ step: [number, number] };
/** A tile of a shape and its cell. `point` is how tall each pointed end of a picket is. */
export function laid(shape: Exclude<Shape, 'rectangle'>, [w, h]: [number, number], point: number, joint: number): Laid {
  const W = w + joint, d = joint / 2;
  if (shape === 'fish-scale') { const cell = scale(W); return { cell, ring: inside(cell, joint), step: [W, W / 2] }; }
  if (shape === 'diamond') {
    // Its sides move out by half a joint, which makes a larger diamond of the same shape.
    const k = 1 + d * Math.hypot(w, h) / 2 / (w * h / 4), four = (a: number, b: number): Ring => [[0, -b], [a, 0], [0, b], [-a, 0]];
    return { ring: four(w / 2, h / 2), cell: four(w * k / 2, h * k / 2), step: [w * k, h * k / 2] };
  }
  const tip = shape === 'hexagon' ? w / Math.sqrt(3) / 2 : point, tall = shape === 'hexagon' ? 4 * tip : h, slope = tip / (w / 2), top = tall / 2 + d * Math.hypot(1, slope), T = slope * W / 2;
  return { ring: pointed(w / 2, tall / 2 - tip, tall / 2), cell: pointed(W / 2, top - T, top), step: [W, 2 * top - T] };
}
/** The outline of a tile's face. The hollows of a fish scale are drawn as they are with no joint. */
export const faceRing = (m: Material): Ring => { const [w, h] = m.size; return m.shape === 'rectangle' || m.shape === 'none' ? [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] : laid(m.shape, m.size, m.point, 0).ring; };

/** Area of one tile's face (mm²), or with a joint, of the tile and its share of the joints around it. */
export const faceArea = (m: Material, joint = 0): number =>
  m.shape === 'rectangle' || m.shape === 'none' ? (m.size[0] + joint) * (m.size[1] + joint) : m.shape === 'hexagon' ? (m.size[0] + joint) * (m.size[0] + joint) * Math.sqrt(3) / 2 : ringArea(laid(m.shape, m.size, m.point, joint).cell);

/** Whether an outline is a diamond stood on its point, or lying: four equal sides, and no square corner. */
export function isDiamond(r: Ring): boolean {
  if (r.length !== 4) return false;
  const [a, b] = [0, 1].map(i => [r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]]), one = Math.hypot(a[0], a[1]), two = Math.hypot(b[0], b[1]);
  return Math.abs(one - two) < 0.01 && Math.abs(a[0] * b[0] + a[1] * b[1]) > 0.001 * one * two;
}
/** Tile that is placed by its middle, because it has no side to lay along a line from a corner. */
export const byMiddle = (r: Ring): boolean => r.length > 4 || isDiamond(r);

/** Three diamonds make a cube only when they are twice as wide at one corner as at the other: 60 and 120 degrees. This is how much their length may
 *  differ from that. Our own choice. */
const CUBE_OFF = 0.03;
export const makesCube = ([w, h]: [number, number]): boolean => { const long = Math.max(w, h), short = Math.min(w, h); return Math.abs(long - short * Math.sqrt(3)) <= CUBE_OFF * long; };
/** The short way across of the diamonds of a cube, true to shape and never smaller than the tile. */
export const cubeSide = ([w, h]: [number, number]): number => Math.max(Math.min(w, h), Math.max(w, h) / Math.sqrt(3));

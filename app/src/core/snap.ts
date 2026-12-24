// Drawing in steps: where a point or a moved part ends up when it catches a line, a point of another part, or the nearest step.
import type { Box, Point } from './geometry.ts';

/** Lines and points to catch. Steps are counted from 0, the middle of the drawing. */
export type Guides = { x: number[]; y: number[]; points: Point[] };
export type Caught = { /** The place, or how far something moves. */ to: Point; /** The upright and the level line it caught. */ x: number | null; y: number | null };

const nearest = (list: number[], v: number, near: number): number | null => { const best = list.reduce<number | null>((b, n) => b === null || Math.abs(n - v) < Math.abs(b - v) ? n : b, null); return best !== null && Math.abs(best - v) <= near ? best : null; };
const onStep = (v: number, step: number) => Math.round(v / step) * step;

/** A point of another part comes first, then lines, then steps. `near` is how close it has to be to catch. A `step` of 0 leaves it where it is. */
export function snapPoint(p: Point, step: number, near: number, guides: Guides): Caught {
  if (!step) return { to: p, x: null, y: null };
  const off = (q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1]), point = guides.points.reduce<Point | null>((b, q) => off(q) <= near && (!b || off(q) < off(b)) ? q : b, null);
  if (point) return { to: point, x: point[0], y: point[1] };
  const x = nearest(guides.x, p[0], near), y = nearest(guides.y, p[1], near);
  return { to: [x ?? onStep(p[0], step), y ?? onStep(p[1], step)], x, y };
}

/** How far to move what lies in `box`, when it is dragged by `move`. Its sides and its middle catch lines; otherwise its middle goes to a step. A move
 *  that is straight but for less than `near` becomes straight. */
export function snapMove(box: Box, move: Point, step: number, near: number, guides: Guides): Caught {
  if (!step) return { to: move, x: null, y: null };
  const axis = (low: number, high: number, d: number, lines: number[]): [number, number | null] => {
    const found = [(low + high) / 2, low, high].flatMap(v => { const line = nearest(lines, v + d, near); return line === null ? [] : [{ line, d: line - v }]; }).reduce<{ line: number; d: number } | null>((b, f) => !b || Math.abs(f.d - d) < Math.abs(b.d - d) - 1e-9 ? f : b, null);
    return found ? [found.d, found.line] : Math.abs(d) < near ? [0, null] : [onStep((low + high) / 2 + d, step) - (low + high) / 2, null];
  };
  const [dx, x] = axis(box.x0, box.x1, move[0], guides.x), [dy, y] = axis(box.y0, box.y1, move[1], guides.y);
  return { to: [dx, dy], x, y };
}

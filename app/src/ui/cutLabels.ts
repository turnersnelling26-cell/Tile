// Where the sizes of the cuts are written on a drawing. No two labels cover each other: one that finds no free place moves along its edge, then, above or
// below a level edge, a step further in with a line back to it, and is left out when there is none. Borders and drawn stone stay free of them, too: past a border along the edge
// the label stands on its far side. Sizes under the job's limit choose first.
import { bounds, type Box, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { contains } from '../core/layout.ts';
import { cutWords, type EdgeCut } from '../core/place.ts';
import type { Units } from '../core/units.ts';

export type CutLabel = { cut: EdgeCut; lines: string[]; /** Its middle, y up. */ at: Point; wide: number; high: number; /** From the edge to the label, where it had to stand further in. */ lead: [Point, Point] | null };
/** Along the edge: the middle first, then beside it. */
const ALONG = [0.5, 0.35, 0.65, 0.2, 0.8, 0.12, 0.88];
export const boxOf = ({ at: [x, y], wide, high }: Pick<CutLabel, 'at' | 'wide' | 'high'>): Box => ({ x0: x - wide / 2, x1: x + wide / 2, y0: y - high / 2, y1: y + high / 2 });
export const covers = (a: Box, b: Box): boolean => a.x1 > b.x0 && a.x0 < b.x1 && a.y1 > b.y0 && a.y0 < b.y1;

/** Whether a box lies on any part of a shape, not only on the box round it: a border is a ring, with room in its middle. */
export function onShape(b: Box, { outer, holes }: Poly): boolean {
  const corners: Point[] = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]]; if (corners.some(p => contains([outer, ...holes], p))) return true;
  return [outer, ...holes].some(r => r.some((p, i) => {
    const q = r[(i + 1) % r.length]; let from = 0, to = 1; // the part of this side that is within the box
    for (const [a, d, low, high] of [[p[0], q[0] - p[0], b.x0, b.x1], [p[1], q[1] - p[1], b.y0, b.y1]]) { if (Math.abs(d) < 1e-9) { if (a <= low || a >= high) return false; continue; } const m = (low - a) / d, n = (high - a) / d; from = Math.max(from, Math.min(m, n)); to = Math.min(to, Math.max(m, n)); }
    return from < to;
  }));
}

/** `keepOff` is what the labels stay clear of; `px` is how many millimetres a pixel of the screen takes. */
export function placeCuts(cuts: EdgeCut[], { outline, keepOff, drawn = [], px, units, besideOpenings }: { outline: Ring; keepOff: Box[]; /** Borders, inlay and mosaic. */ drawn?: Poly[]; px: number; units: Units; /** Beside a niche or window they matter only while the tile is being moved. */ besideOpenings: boolean }): CutLabel[] {
  const taken = [...keepOff], out: CutLabel[] = [], wall = bounds([outline]);
  // Those beside openings have less room than the edges of the surface; among the rest the narrow cuts matter most.
  const order = cuts.filter(c => besideOpenings || !c.opening).toSorted((a, b) => +b.small - +a.small || +!!b.opening - +!!a.opening);
  const inWall = (b: Box) => b.x0 >= wall.x0 && b.x1 <= wall.x1 && b.y0 >= wall.y0 && b.y1 <= wall.y1;
  for (const c of order) {
    // At an upright edge several sizes stand under each other, which leaves the drawing in sight.
    const level = c.end === 'bottom' || c.end === 'top', words = cutWords(c, units), along = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]);
    const place = (lines: string[], further: number, within: boolean, off = drawn): CutLabel | null => {
      const wide = (Math.max(...lines.map(l => l.trim().length)) * 6.4 + 14) * px, high = (lines.length * 14 + 5) * px;
      if (along < (level ? wide * 1.15 : high * 1.3) * (c.opening ? 0.75 : 1)) return null; // beside a niche there is room past its corners
      const step = level ? further * (high + 5 * px) : further * 14 * px;
      for (const t of ALONG) {
        const edge: Point = [c.from[0] + (c.to[0] - c.from[0]) * t, c.from[1] + (c.to[1] - c.from[1]) * t];
        const at: Point = [edge[0] + c.inward[0] * (wide / 2 + 7 * px + step), edge[1] + c.inward[1] * (high / 2 + 7 * px + step)], box = boxOf({ at, wide, high });
        if (c.opening && !inWall(box)) continue;
        if (within && ![[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]].every(p => contains([outline], p as Point))) continue;
        if (taken.some(b => covers(box, b)) || off.some(s => onShape(box, s))) continue;
        return { cut: c, lines, at, wide, high, lead: further ? [edge, [at[0] - c.inward[0] * wide / 2, at[1] - c.inward[1] * high / 2]] : null };
      }
      return null;
    };
    // Where all sizes do not fit, the smallest alone: it is the one that matters.
    const all = level ? [words] : words.split(/(?<=, )/), least = c.sizes.length > 1 ? [`from ${cutWords({ ...c, full: false, sizes: [Math.min(...c.sizes)] }, units)}`] : null;
    const either = (further: number, within: boolean, off = drawn) => place(all, further, within, off) ?? (least && place(least, further, within, off));
    // On a curb or another narrow surface a label cannot help reaching over the edge.
    let found = either(0, true) ?? (level ? either(1, true) ?? either(2, true) : null);
    // Over a border along the edge, up to about 100 pixels in.
    if (!found && drawn.length && !c.opening) for (let further = level ? 3 : 1; further <= (level ? 3 : 7) && !found; further++) found = either(further, true);
    found ??= either(0, false);
    // The strip between a drain and the edge of the floor is often lower than a label: a cut that is too narrow is then written past the end of the drain, with a line to it.
    if (!found && c.opening && c.small) for (const [end, other] of [[c.to, c.from], [c.from, c.to]]) {
      const lines = least ?? all, wide = (Math.max(...lines.map(l => l.trim().length)) * 6.4 + 14) * px, high = (lines.length * 14 + 5) * px, out = [Math.sign(Math.round(end[0] - other[0])), Math.sign(Math.round(end[1] - other[1]))], half = level ? wide / 2 : high / 2;
      const at: Point = level ? [end[0] + out[0] * (half + 12 * px), end[1]] : [end[0], end[1] + out[1] * (half + 12 * px)], box = boxOf({ at, wide, high });
      if (!inWall(box) || taken.some(b => covers(box, b)) || drawn.some(d => onShape(box, d))) continue;
      found = { cut: c, lines, at, wide, high, lead: [end, [at[0] - (level ? out[0] * half : 0), at[1] - (level ? 0 : out[1] * half)]] }; break;
    }
    // A cut that is too narrow is worth more than the drawing under its size.
    if (!found && c.small && drawn.length) found = either(0, true, []);
    if (found) { out.push(found); taken.push(boxOf(found)); }
  }
  return out;
}

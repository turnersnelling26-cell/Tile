// Where the sizes of the cuts are written on a drawing. No two labels cover each other: one that finds no free place moves along its edge, then, above or
// below a level edge, a step further in with a line back to it, and is left out when there is none. Sizes under the job's limit choose first.
import { bounds, type Box, type Point, type Ring } from '../core/geometry.ts';
import { contains } from '../core/layout.ts';
import { cutWords, type EdgeCut } from '../core/place.ts';
import type { Units } from '../core/units.ts';

export type CutLabel = { cut: EdgeCut; lines: string[]; /** Its middle, y up. */ at: Point; wide: number; high: number; /** From the edge to the label, where it had to stand further in. */ lead: [Point, Point] | null };
/** Along the edge: the middle first, then beside it. */
const ALONG = [0.5, 0.35, 0.65, 0.2, 0.8, 0.12, 0.88];
export const boxOf = ({ at: [x, y], wide, high }: Pick<CutLabel, 'at' | 'wide' | 'high'>): Box => ({ x0: x - wide / 2, x1: x + wide / 2, y0: y - high / 2, y1: y + high / 2 });
export const covers = (a: Box, b: Box): boolean => a.x1 > b.x0 && a.x0 < b.x1 && a.y1 > b.y0 && a.y0 < b.y1;

/** `keepOff` is what the labels stay clear of; `px` is how many millimetres a pixel of the screen takes. */
export function placeCuts(cuts: EdgeCut[], { outline, keepOff, px, units, besideOpenings }: { outline: Ring; keepOff: Box[]; px: number; units: Units; /** Beside a niche or window they matter only while the tile is being moved. */ besideOpenings: boolean }): CutLabel[] {
  const taken = [...keepOff], out: CutLabel[] = [], wall = bounds([outline]);
  // Those beside openings have less room than the edges of the surface; among the rest the narrow cuts matter most.
  const order = cuts.filter(c => besideOpenings || !c.opening).toSorted((a, b) => +b.small - +a.small || +!!b.opening - +!!a.opening);
  for (const c of order) {
    // At an upright edge several sizes stand under each other, which leaves the drawing in sight.
    const level = c.end === 'bottom' || c.end === 'top', words = cutWords(c, units), along = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]);
    const place = (lines: string[], further: number, within: boolean): CutLabel | null => {
      const wide = (Math.max(...lines.map(l => l.trim().length)) * 6.4 + 14) * px, high = (lines.length * 14 + 5) * px;
      if (along < (level ? wide * 1.15 : high * 1.3) * (c.opening ? 0.75 : 1)) return null; // beside a niche there is room past its corners
      const step = further * (high + 5 * px);
      for (const t of ALONG) {
        const edge: Point = [c.from[0] + (c.to[0] - c.from[0]) * t, c.from[1] + (c.to[1] - c.from[1]) * t];
        const at: Point = [edge[0] + c.inward[0] * (wide / 2 + 7 * px + step), edge[1] + c.inward[1] * (high / 2 + 7 * px + step)], box = boxOf({ at, wide, high });
        if (c.opening && (box.x0 < wall.x0 || box.x1 > wall.x1)) continue;
        if (within && ![[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]].every(p => contains([outline], p as Point))) continue;
        if (taken.some(b => covers(box, b))) continue;
        return { cut: c, lines, at, wide, high, lead: further ? [edge, [at[0] - c.inward[0] * wide / 2, at[1] - c.inward[1] * high / 2]] : null };
      }
      return null;
    };
    // Where all sizes do not fit, the smallest alone: it is the one that matters.
    const all = level ? [words] : words.split(/(?<=, )/), least = c.sizes.length > 1 ? [`from ${cutWords({ ...c, full: false, sizes: [Math.min(...c.sizes)] }, units)}`] : null;
    const either = (further: number, within: boolean) => place(all, further, within) ?? (least && place(least, further, within));
    // On a curb or another narrow surface a label cannot help reaching over the edge.
    const found = either(0, true) ?? (level ? either(1, true) ?? either(2, true) : null) ?? either(0, false);
    if (found) { out.push(found); taken.push(boxOf(found)); }
  }
  return out;
}

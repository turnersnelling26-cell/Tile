// Tiles that lie across the line between two floors in a doorway. Each floor is laid out by itself, so such a tile is a part on each of them; at the saw, on its label and in the checks it is one.
import { area, offset, union, type Poly } from './geometry.ts';
import type { Job, Surface } from './job.ts';
import { layoutSurface, type Piece } from './layout.ts';
import { onFloor, onward, seenFrom, throughs } from './through.ts';

/** mm: tiles of two floors closer than this are the same one. As for rows that meet (through.ts). */
const SAME_PLACE = 1;
/** mm: how close to the line the parts have to end, and how much they are grown to become one shape without a hairline between them. */
const AT = 0.1, GROW = 0.02;
/** mm²: a tile that loses less than this is whole. As in layout.ts. */
const CHIP = 1;

/** One tile with a part on each of two or more floors. */
export type Across = {
  /** The floor with the largest part: the tile is numbered and cut there. */ on: Surface; own: Piece;
  /** The tile as it is cut, on that floor. */ whole: Piece;
  parts: { floor: Surface; piece: Piece }[];
};

/** Every tile that lies across a doorway, found by any of its parts. Empty where no tile runs on. */
export function acrossDoors(job: Job): Map<Piece, Across> {
  const found = new Map<Piece, Across>(), ways = throughs(job).filter(t => t.gap <= 1); if (!ways.length) return found;
  const laid = (s: Surface, layer: string) => { try { return layoutSurface(job, s.id).layers.find(l => l.layer.id === layer)?.pieces ?? []; } catch { return []; } };
  const middle = (r: Piece['whole']) => [0, 1].map(i => r.reduce((n, p) => n + p[i], 0) / r.length), groups: Across['parts'][] = [], order = (s: Surface) => job.surfaces.indexOf(s);
  for (const s of job.surfaces) for (const { t, l, m } of onward(job, s, ways)) {
    if (order(t.a) > order(t.b) && ways.some(x => x.a === t.b && x.b === t.a)) continue; // each doorway once
    // Only what ends on the line.
    const [p, q] = onFloor(t.a, [t.from, t.to]), long = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
    const ends = (r: Piece['whole']) => r.filter(v => Math.abs((v[0] - p[0]) * u[1] - (v[1] - p[1]) * u[0]) < AT && (v[0] - p[0]) * u[0] + (v[1] - p[1]) * u[1] > -AT && (v[0] - p[0]) * u[0] + (v[1] - p[1]) * u[1] < long + AT).length > 1;
    const there = laid(t.b, m.id).map(piece => ({ piece, whole: seenFrom(t.b, t.a, piece.whole), outer: seenFrom(t.b, t.a, piece.shape.outer) })).filter(x => ends(x.outer));
    for (const piece of laid(t.a, l.id)) if (piece.cut && ends(piece.shape.outer)) {
      const c = middle(piece.whole), other = there.find(x => { const d = middle(x.whole); return x.piece.material === piece.material && Math.hypot(c[0] - d[0], c[1] - d[1]) < SAME_PLACE && one([piece.shape, { outer: x.outer, holes: x.piece.shape.holes.map(h => seenFrom(t.b, t.a, h)) }]).length === 1; }); if (!other) continue;
      const near = groups.filter(g => g.some(x => x.piece === piece || x.piece === other.piece)), all = near.flat(); // a tile in the corner of a hall can lie in two doorways
      for (const x of [{ floor: t.a, piece }, { floor: t.b, piece: other.piece }]) if (!all.some(y => y.piece === x.piece)) all.push(x);
      for (const g of near) groups.splice(groups.indexOf(g), 1); groups.push(all);
    }
  }
  for (const parts of groups) {
    parts.sort((a, b) => order(a.floor) - order(b.floor)); const { floor: on, piece: own } = parts.reduce((a, b) => b.piece.area > a.piece.area + CHIP ? b : a);
    const [shape, ...more] = one(parts.map(({ floor, piece }): Poly => ({ outer: seenFrom(floor, on, piece.shape.outer), holes: piece.shape.holes.map(h => seenFrom(floor, on, h)) }))); if (!shape || more.length) continue;
    const full = area([{ outer: own.whole, holes: [] }]), size = area([shape]), cut = full - size >= CHIP + full * 1e-4, across: Across = { on, own, parts, whole: { ...own, shape: cut ? shape : { outer: own.whole, holes: [] }, area: cut ? size : full, cut } };
    for (const x of parts) found.set(x.piece, across);
  }
  return found;
}
const one = (parts: Poly[]): Poly[] => offset(union(parts.flatMap(p => offset([p], GROW))), -GROW);

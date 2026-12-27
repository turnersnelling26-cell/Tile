// The cut list for field tile and rows of border tile: which tiles have to be cut, how, and how many of each.
// Small tile on sheets is listed by the sheet (core/sheets.ts). Inlay is numbered in nest.ts instead, because every piece of it is cut. Mosaic chips are nipped by hand on their pattern (sections.ts).
import { flagCut, isNarrow } from '../core/checks.ts';
import { bounds, ringArea, rotate, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { meetings, miters, sameSide, type Side } from '../core/sides.ts';
import { hasMap, type Job, type Layer, type Material, type Surface } from '../core/job.ts';
import type { Across } from '../core/across.ts';
import type { Piece, SurfaceLayout } from '../core/layout.ts';
import { begun, toUpright, turnsAlike } from '../core/motifs.ts';
import { roundOf, type Round } from '../core/round.ts';
import { isDiamond } from '../core/tileShape.ts';

/** straight: only cuts from side to side, square to the tile. angled: the same at an angle. notch: a corner or slot taken out.
 *  hole: a hole inside the tile. round: a round hole for a pipe, or the part of one that falls in this tile. shaped: a curve or a long outline, which needs a template. */
export type CutKind = 'straight' | 'angled' | 'notch' | 'hole' | 'round' | 'shaped';
export type TileCut = {
  /** The number on the drawing, and the surface's own number in front of it for the label: 7 and 2-7. */ number: number; label: string;
  layer: Layer; material: Material; kind: CutKind;
  /** The finished piece and the tile it is cut from, face up, long side across, with the tile's lower left at (0, 0). */ shape: Poly; tile: Ring;
  /** Width and height of the finished piece, as it lies in `shape`. */ size: [number, number];
  /** Every place it goes. They are alike to within SAME, some of them turned. Tile with a pattern on its face lies here with the pattern as on the unturned tile, and is turned only where that shows the same. */ pieces: Piece[];
  /** Round holes that take something out of it, in the same directions as `shape`. The middle can lie off the tile. */ rounds: Round[];
  /** Has a part narrower than the job's limit. */ narrow: boolean;
  /** Lies across a doorway: the names of the other floors it goes on into. */ into?: string[];
};
export type SurfaceCuts = { cuts: TileCut[]; /** Tiles laid whole, by layer. */ whole: Map<Layer, number>; /** Parts of tiles that lie across a doorway and have no number here: `label` is the one on the sheet of the floor `on`, null when the tile is laid whole. */ rest?: { piece: Piece; on: Surface; label: string | null }[] };

/** Cuts whose corners are all this close (mm, about 1/64 in) get one number. Our own choice: finer than a tile saw is set by hand. */
export const SAME = 0.4;
const ON = 0.05; // mm: closer to a side of the tile than this is on it
const MOST_SIDES = 8;
const ROUND = 0.15; // mm: closer to a circle than this is on it

const gap = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** How far a point is from the line between two others. */
export function toLine(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return gap(p, [a[0] + t * dx, a[1] + t * dy]);
}
/** Without points that do not turn, which the polygon library sometimes leaves on a straight side. */
function corners(r: Ring): Ring {
  const n = r.length, c = [0, 1].map(i => r.reduce((s, p) => s + p[i], 0) / n) as Point;
  const first = r.reduce((best, p, i) => gap(p, c) > gap(r[best], c) + 1e-6 ? i : best, 0); // the furthest point is always a corner
  const ring = [...r.slice(first), ...r.slice(0, first), r[first]], keep: Ring = [ring[0]];
  let skipped: Ring = [];
  for (let i = 1; i < n; i++) {
    skipped.push(ring[i]);
    if (skipped.some(p => toLine(p, keep.at(-1)!, ring[i + 1]) > 0.02)) { keep.push(ring[i]); skipped = []; }
  }
  return keep;
}

/** Turns a piece and its tile so the tile lies face up with its long side across (other shapes than rectangles stand upright) and its lower left at (0, 0). Never flips it. */
export function onTile(piece: Pick<Piece, 'whole' | 'shape'>, rounds: Round[] = []): { shape: Poly; tile: Ring; rounds: Round[] } {
  const [a, b, c, d] = piece.whole, up = isDiamond(piece.whole) ? null : piece.whole.length === 4 ? gap(a, b) >= gap(b, c) - 1e-6 ? [a, b] : [b, c] : null;
  const angle = ([p, q]: Point[]) => Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI, 
    // A hexagon's or picket's first side runs up, a triangle's is its base, a diamond stands on its sharp point, and a fish scale, lantern, star or cross starts at its top.
    deg = up ? angle(up) : angle(isDiamond(piece.whole) ? gap(a, c) >= gap(b, d) ? [a, c] : [b, d] : piece.whole.length > 8 ? [piece.whole[piece.whole.length / 2], a] : [a, b]) - (piece.whole.length === 3 ? 0 : 90);
  const box = bounds([piece.whole.map(p => rotate(p, -deg))]), put = (r: Ring): Ring => r.map(p => { const [x, y] = rotate(p, -deg); return [x - box.x0, y - box.y0]; });
  return { tile: put(piece.whole), shape: { outer: corners(put(piece.shape.outer)), holes: piece.shape.holes.map(h => corners(put(h))) }, rounds: rounds.map(r => ({ at: put([r.at])[0], d: r.d })) };
}

const alike = (a: Ring, b: Ring, off: number): boolean => a.length === b.length && b.some((_, k) => a.every((p, i) => gap(p, b[(i + k) % b.length]) <= off));
export const alikeShapes = (a: Poly, b: Poly, off = SAME): boolean => a.holes.length === b.holes.length && alike(a.outer, b.outer, off) && a.holes.every(h => b.holes.some(g => alike(h, g, off)));

/** The sides of a finished piece that have to be cut: those not on a side of its tile. */
export const cutSides = (shape: Poly, tile: Ring): [Point, Point][] => shape.outer.map((p, i): [Point, Point] => [p, shape.outer[(i + 1) % shape.outer.length]])
  .filter(([p, q]) => !tile.some((a, i) => { const b = tile[(i + 1) % tile.length]; return toLine(p, a, b) < ON && toLine(q, a, b) < ON; }));

/** Whether a line of a cut is a part of one of its round holes. */
export const onRound = (rounds: Round[], p: Point, q: Point): boolean => rounds.some(({ at, d }) => [p, q].every(x => Math.abs(gap(x, at) - d / 2) < ROUND));
/** The round holes that reach into a piece, as large as they are cut: with the edge gap of the tile all round. A square one is a hole or a notch like any other. */
const roundsIn = (surface: Surface, { edgeJoint }: Layer, { shape }: Piece): Round[] => surface.openings.flatMap(o => {
  const r = roundOf(o), d = r ? r.d + 2 * edgeJoint : 0;
  return r && !r.square && [shape.outer, ...shape.holes].some(ring => ring.some((p, i) => onRound([{ ...r, d }], p, ring[(i + 1) % ring.length]))) ? [{ ...r, d }] : [];
});

function kindOf(shape: Poly, tile: Ring, rounds: Round[]): CutKind {
  const cut = cutSides(shape, tile).filter(([p, q]) => !onRound(rounds, p, q)), r = shape.outer, turn = Math.sign(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - p[1] * q[0]; }, 0));
  if (cut.length > MOST_SIDES || shape.holes.some(h => h.length > MOST_SIDES && !onRound(rounds, h[0], h[1]))) return 'shaped';
  if (rounds.length) return 'round';
  if (shape.holes.length) return 'hole';
  // Only where a cut turns into the piece: the hollows a fish scale has of its own are not cut.
  const hollow = r.some((p, i) => { const o = r[(i + r.length - 1) % r.length], q = r[(i + 1) % r.length]; return cut.some(([a]) => a === p || a === o) && ((p[0] - o[0]) * (q[1] - p[1]) - (p[1] - o[1]) * (q[0] - p[0])) * turn < -1e-3; });
  if (hollow) return 'notch';
  // Square to the tile: less than ON out over the length of the cut, or along one of its other directions for a hexagon.
  return cut.every(([p, q]) => Math.min(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) < ON) ? 'straight' : 'angled';
}

export type MiterCuts = { side: Side; /** How far the blade leans from square, in degrees. */ angle: number; pieces: Piece[] };
/** The pieces whose end is beveled, by the side they end at. Sizes are of the face, so the bevel only takes away behind it. */
export function miterCuts(job: Job, surface: Surface, layout: SurfaceLayout, all = meetings(job)): MiterCuts[] {
  const found: MiterCuts[] = [];
  for (const { one, over, half, slope, from, length: run } of miters(job, surface, all)) {
    const { a, b, length, inward: [u, v] } = one;
    const pieces = layout.layers.flatMap(({ layer, pieces }) => pieces.filter(p => p.shape.outer.some((q, i) => {
      // An edge of the piece that lies where the tile ends in the miter.
      const ends = [q, p.shape.outer[(i + 1) % p.shape.outer.length]], along = ends.map(([x, y]) => ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / length);
      return ends.every(([x, y]) => Math.abs((a[0] - x) * u + (a[1] - y) * v - over + layer.edgeJoint * half) < ON) && Math.min(Math.max(...along), from + run) - Math.max(Math.min(...along), from) > 1;
    })));
    const known = found.find(m => sameSide(m.side, one)), angle = Math.atan(slope) * 180 / Math.PI;
    if (known) known.pieces.push(...pieces.filter(p => !known.pieces.includes(p))); else found.push({ side: one, angle, pieces });
  }
  return found;
}

/** Turns a cut of patterned tile on its page so that the pattern lies as on the unturned tile: half a circle cut off on the left is another piece than the same cut on the right. */
function faced(p: Piece, on: ReturnType<typeof onTile>): ReturnType<typeof onTile> {
  const by = toUpright(p.material, p, on.tile); if (by === null) return on;
  const b = bounds([on.tile]), mid: Point = [b.x1 / 2, b.y1 / 2], put = (r: Ring): Ring => by ? r.map(q => rotate(q, by, mid)) : r;
  return { tile: on.tile.length === 4 ? [[0, 0], [b.x1, 0], [b.x1, b.y1], [0, b.y1]] : on.tile.length === 6 ? begun(put(on.tile)) : put(on.tile), shape: { outer: put(on.shape.outer), holes: on.shape.holes.map(put) }, rounds: on.rounds.map(r => ({ at: put([r.at])[0], d: r.d })) };
}

/** Numbers the cuts of one surface, layer by layer, from the bottom row up and from left to right. `index` is its place in the job.
 *  `across`: the tiles that lie across doorways (core/across.ts). Each is one piece on the floor that has the largest part of it, and is left out on the others. */
export function surfaceCuts(job: Job, surface: Surface, layout: SurfaceLayout, across?: Map<Piece, Across>): SurfaceCuts {
  const cuts: TileCut[] = [], whole = new Map<Layer, number>(), index = job.surfaces.indexOf(surface) + 1;
  for (const { layer, pieces, sheets } of layout.layers) {
    if (hasMap(layer) || sheets) continue; // sheets are trimmed in place: see sheetCuts
    const joined = (p: Piece) => across?.get(p), here = (p: Piece) => { const x = joined(p); return !x || x.own === p; }, cutOf = (p: Piece) => joined(p)?.whole ?? p;
    whole.set(layer, pieces.filter(p => here(p) && !cutOf(p).cut).length);
    const own: (TileCut & { turned: Poly[]; area: number })[] = [];
    const rows = pieces.filter(p => here(p) && cutOf(p).cut).map(p => { const b = bounds([p.whole]); return { p, row: Math.round((b.y0 + b.y1) / 2 / (Math.min(...p.material.size) / 2)), x: b.x0 }; });
    for (const { p } of rows.sort((a, b) => a.row - b.row || a.x - b.x)) {
      const { shape, tile, rounds } = faced(p, onTile(cutOf(p), roundsIn(surface, layer, p))), size = cutOf(p).area, into = joined(p)?.parts.filter(x => x.floor !== surface).map(x => x.floor.name), slack = SAME * shape.outer.reduce((s, q, i) => s + gap(q, shape.outer[(i + 1) % shape.outer.length]), 0) * 1.5 + 1;
      const same = own.find(c => c.material === p.material && Math.abs(c.area - size) <= slack && c.into?.join() === into?.join() && c.turned.some(t => alikeShapes(shape, t)));
      if (same) { same.pieces.push(p); continue; }
      const b = bounds([shape.outer]), middle = [0, 1].map(k => tile.length === 3 ? tile.reduce((t, q) => t + q[k], 0) / 3 : Math.max(...tile.map(q => q[k])) / 2) as Point;
      const spin = (by: number) => (r: Ring) => r.map(q => rotate(q, by, middle)), step = [45, 60, 90, 120, 180].find(by => alike(spin(by)(tile), tile, 0.01)) ?? 360, ways = Array.from({ length: 360 / step }, (_, k) => k * step), number = cuts.length + own.length + 1;
      const turned = (toUpright(p.material, p, tile) === null ? ways : turnsAlike(p.material, ways)).map((deg): Poly => { const by = spin(deg); return { outer: by(shape.outer), holes: shape.holes.map(by) }; });
      own.push({ number, label: `${index}-${number}`, layer, material: p.material, kind: kindOf(shape, tile, rounds), shape, tile, rounds, size: [b.x1 - b.x0, b.y1 - b.y0], pieces: [p], narrow: isNarrow(cutOf(p), flagCut(job, p.material, layer)), ...into && { into }, turned, area: ringArea(shape.outer) - shape.holes.reduce((s, r) => s + ringArea(r), 0) });
    }
    cuts.push(...own.map(({ turned, area, ...c }) => c));
  }
  return { cuts, whole };
}
